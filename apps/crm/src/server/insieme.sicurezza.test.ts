/**
 * crm-sicurezza, L-19: tentativi mandati tutti insieme (docs/security/threat-crm.md, S-11, S-12,
 * S-20, S-21). Il servizio usa sei connessioni vere, come in produzione: con quella sola delle
 * altre prove le transazioni andrebbero in fila comunque e un blocco mancante non si vedrebbe.
 *
 * Per aprirle `crm_app` riceve accesso e credenziale casuale solo per la durata di questo file.
 */
import { randomBytes } from 'node:crypto';
import { crm } from '@haccp/db';
import type postgres from 'postgres';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { OpzioniApp } from './app.js';
import { sblocca } from './comandi/operazioni.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  emailProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  registroDopo,
  ultimoProgressivo,
  urlAdminDbProva,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';

/** Come in `main.ts`. */
const CONNESSIONI = 6;

let s: ServizioProva;
let gruppo: postgres.Sql;

beforeAll(async () => {
  const preparazione = await creaServizioProva();
  const credenziale = randomBytes(24).toString('hex');
  await preparazione.admin.unsafe(`alter role crm_app with login password '${credenziale}'`);
  await preparazione.chiudi();
  const u = new URL(urlAdminDbProva());
  u.username = 'crm_app';
  u.password = credenziale;
  gruppo = crm.creaConnessioneCrm(u.toString(), { max: CONNESSIONI });
  const app: Partial<OpzioniApp> = { sql: gruppo };
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' }, app });
  // Tutte aperte davvero prima di cominciare.
  const aperte = await Promise.all(
    Array.from(
      { length: CONNESSIONI },
      () => gruppo<{ p: number }[]>`select pg_backend_pid() as p, pg_sleep(0.2)`,
    ),
  );
  expect(new Set(aperte.map((r) => r[0]?.p)).size).toBe(CONNESSIONI);
});
afterEach(async () => {
  await s.app.avvisi.finiti();
  await sblocca(s.comando);
});
afterAll(async () => {
  await s.app.avvisi.finiti();
  await s.app.close();
  await gruppo.end({ timeout: 5 });
  await s.admin.unsafe('alter role crm_app with nologin password null');
  await s.chiudi();
});

const nuovo = () => creaOperatoreAttivato(s, { ip: indirizzoProva() });
const sbagliato = (op: OperatoreProva) => (op.codice() === '000000' ? '111111' : '000000');
const insieme = <T>(quante: number, fai: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: quante }, (_, i) => fai(i)));
const conta = (stati: number[]) =>
  Object.fromEntries(
    [...new Set(stati)].sort().map((x) => [x, stati.filter((y) => y === x).length]),
  );
const codice = (cookie: string, valore: string) =>
  s.chiedi('POST', '/api/accesso/codice', {
    cookie,
    ip: indirizzoProva(),
    corpo: { codice: valore },
  });
/** Tentativi di accesso davvero verificati, senza quelli respinti perché già bloccato. */
const verificati = async (da: number) =>
  (await registroDopo(s, da)).filter(
    (r) => r.azione === 'accesso.fallito' && r.dettagli.motivo !== 'bloccato',
  ).length;

describe('L-19: cinque tentativi anche tutti insieme', () => {
  it.each([
    ['/api/aziende/esporta', false],
    ['/api/profilo/codici-recupero', true],
    ['/api/profilo/secondo-fattore/prepara', true],
  ])('%s', async (url, conPassword) => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    await s.app.avvisi.finiti();
    const da = await ultimoProgressivo(s);
    const prova = (valore: string) =>
      s.chiedi('POST', url, {
        cookie,
        corpo: { codice: valore, ...(conPassword ? { passwordAttuale: op.password } : {}) },
      });
    const errato = sbagliato(op);
    const stati = conta((await insieme(30, () => prova(errato))).map((r) => r.statusCode));
    expect(stati).toEqual({ 401: 25, 403: 5 });
    const righe = (await registroDopo(s, da)).filter((r) => r.azione === 'profilo.conferma_errata');
    expect(righe).toHaveLength(5);
    expect((await prova(op.codice())).statusCode).toBe(401);
  });

  it('accesso, secondo passo: molte sfide aperte con la password giusta', async () => {
    const op = await nuovo();
    const sfide = await insieme(20, () =>
      primoPasso(s, op.email, op.password, { ip: indirizzoProva() }),
    );
    expect(sfide.every((x) => x.risposta.statusCode === 200)).toBe(true);
    const da = await ultimoProgressivo(s);
    const errato = sbagliato(op);
    const esiti = await insieme(19, (i) => codice(sfide[i]?.cookie ?? '', errato));
    expect(conta(esiti.map((r) => r.statusCode))).toEqual({ 401: 5, 429: 14 });
    expect(await verificati(da)).toBe(5);
    expect((await codice(sfide[19]?.cookie ?? '', op.codice())).statusCode).toBe(429);
  });

  it('accesso, primo passo: password sbagliate; un’email inesistente risponde allo stesso modo', async () => {
    const op = await nuovo();
    const giro = async (email: string) => {
      const da = await ultimoProgressivo(s);
      const r = await insieme(20, () =>
        primoPasso(s, email, passwordProva(), { ip: indirizzoProva() }),
      );
      await s.app.avvisi.finiti();
      expect(await verificati(da)).toBe(5);
      const forme = r.map(({ risposta: x, cookie }) =>
        JSON.stringify([x.statusCode, x.body, x.headers['retry-after'], cookie.length]),
      );
      return [...new Set(forme)].sort().map((f) => [f, forme.filter((g) => g === f).length]);
    };
    const esistente = await giro(op.email);
    expect(esistente.map(([, quante]) => quante)).toEqual([5, 15]);
    expect(await giro(emailProva('nessuno'))).toEqual(esistente);
    // Bloccato: nemmeno la password giusta, nemmeno da un indirizzo nuovo.
    const r = await primoPasso(s, op.email, op.password, { ip: indirizzoProva() });
    expect(r.risposta.statusCode).toBe(429);
  });
});
