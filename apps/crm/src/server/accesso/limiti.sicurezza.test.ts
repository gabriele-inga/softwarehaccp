/**
 * crm-sicurezza, cancello della fase 2: tentativi (docs/security/threat-crm.md, parte C).
 *
 * S-20 limiti per indirizzo su accesso, codice e attivazione; 429 con Retry-After; nessuna
 *      intestazione inoltrata creduta
 * S-21 blocco per account dopo 5 errori (password e codice sommati, da indirizzi diversi), 15
 *      minuti, nel database (resiste a un riavvio), anche per email inesistenti
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sblocca } from '../comandi/operazioni.js';
import {
  cookieDa,
  creaOperatoreAttivato,
  creaServizioProva,
  emailProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  type ServizioProva,
} from '../prova/aiuti.js';
import { COOKIE_SESSIONE } from '../sessioni.js';

const sbagliato = (giusto: string) => (giusto === '000000' ? '111111' : '000000');

describe('S-20: limite per indirizzo (soglia predefinita, 30 in 15 minuti)', () => {
  let s: ServizioProva;
  beforeAll(async () => {
    // Nessuna soglia nell'ambiente: vale quella predefinita, la stessa della produzione.
    s = await creaServizioProva();
  });
  afterAll(async () => {
    await s.chiudi();
  });

  it('oltre la soglia 429 con Retry-After, anche con dati giusti; un altro indirizzo non è toccato', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const ip = indirizzoProva();
    for (let i = 0; i < 30; i++) {
      // Email sempre diverse: il blocco per account non entra in gioco.
      const { risposta } = await primoPasso(s, emailProva('nessuno'), passwordProva(), {
        ip,
        // Intestazioni inoltrate inventate: non devono cambiare l'indirizzo contato.
        intestazioni: { 'x-forwarded-for': indirizzoProva(), 'x-real-ip': indirizzoProva() },
      });
      expect(risposta.statusCode, `tentativo ${String(i + 1)}`).toBe(200);
    }
    const oltre = await primoPasso(s, op.email, op.password, {
      ip,
      intestazioni: { 'x-forwarded-for': indirizzoProva(), forwarded: `for=${indirizzoProva()}` },
    });
    expect(oltre.risposta.statusCode).toBe(429);
    const attesa = Number(oltre.risposta.headers['retry-after']);
    expect(attesa).toBeGreaterThan(0);
    expect(attesa).toBeLessThanOrEqual(15 * 60);
    // Anche il secondo passo condivide il contatore.
    const codice = await s.chiedi('POST', '/api/accesso/codice', {
      ip,
      corpo: { codice: '123456' },
    });
    expect(codice.statusCode).toBe(429);
    // Un altro indirizzo entra.
    expect(await entra(s, op, { ip: indirizzoProva() })).toContain(COOKIE_SESSIONE);
  });

  it('rotte di attivazione: 10 all’ora per indirizzo', async () => {
    const ip = indirizzoProva();
    const codici: number[] = [];
    for (let i = 0; i < 11; i++) {
      const r = await s.chiedi('POST', '/api/attivazione/verifica', {
        ip,
        corpo: { token: 'C'.repeat(43) },
        intestazioni: { 'x-forwarded-for': indirizzoProva() },
      });
      codici.push(r.statusCode);
    }
    expect(codici.slice(0, 10).every((c) => c === 404)).toBe(true);
    expect(codici[10]).toBe(429);
  });
});

describe('S-21: blocco per account', () => {
  let s: ServizioProva;
  beforeAll(async () => {
    s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
  });
  afterAll(async () => {
    await s.chiudi();
  });

  it('errori di password e codice da indirizzi diversi si sommano: al quinto blocco anche le credenziali giuste', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    for (let i = 0; i < 3; i++) {
      const { risposta } = await primoPasso(s, op.email, passwordProva(), { ip: indirizzoProva() });
      expect(risposta.statusCode).toBe(200);
    }
    const ip = indirizzoProva();
    const { cookie } = await primoPasso(s, op.email, op.password, { ip });
    for (let i = 0; i < 2; i++) {
      const r = await s.chiedi('POST', '/api/accesso/codice', {
        ip,
        cookie,
        corpo: { codice: sbagliato(op.codice()) },
      });
      expect(r.statusCode).toBe(401);
    }
    // Credenziali giuste, da un indirizzo mai visto: bloccato.
    const giusto = await primoPasso(s, op.email, op.password, { ip: indirizzoProva() });
    expect(giusto.risposta.statusCode).toBe(429);
    expect(Number(giusto.risposta.headers['retry-after'])).toBeGreaterThan(14 * 60);
    expect(cookieDa(giusto.risposta, COOKIE_SESSIONE)).toBeUndefined();
    // Anche con una sfida già aperta prima del blocco e il codice giusto.
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      ip,
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(429);

    // Riavvio del servizio: il blocco resta (sta nel database).
    const riavviato = await creaServizioProva({
      env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
      orologio: s.orologio,
    });
    try {
      const dopo = await primoPasso(riavviato, op.email, op.password, { ip: indirizzoProva() });
      expect(dopo.risposta.statusCode).toBe(429);
    } finally {
      await riavviato.chiudi();
    }

    // Dopo 15 minuti si rientra.
    s.orologio.avanza(15 * 60_000 + 1000);
    expect(await entra(s, op, { ip: indirizzoProva() })).toContain(COOKIE_SESSIONE);
  });

  it('lo stesso per un’email che non esiste, e il blocco di un’email non tocca le altre', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const nessuno = emailProva('nessuno');
    const stati: number[] = [];
    for (let i = 0; i < 6; i++) {
      stati.push(
        (await primoPasso(s, nessuno, passwordProva(), { ip: indirizzoProva() })).risposta
          .statusCode,
      );
    }
    expect(stati).toEqual([200, 200, 200, 200, 200, 429]);
    // Maiuscole e spazi non creano un'altra chiave.
    const variante = await primoPasso(s, ` ${nessuno.toUpperCase()} `, passwordProva());
    expect(variante.risposta.statusCode).toBe(429);
    expect(await entra(s, op)).toContain(COOKIE_SESSIONE);
    await sblocca(s.comando);
  });

  it('un errore dopo la fine della finestra riparte da uno', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    for (let i = 0; i < 4; i++) await primoPasso(s, op.email, passwordProva());
    s.orologio.avanza(15 * 60_000 + 1000);
    for (let i = 0; i < 4; i++) await primoPasso(s, op.email, passwordProva());
    expect(await entra(s, op)).toContain(COOKIE_SESSIONE);
  });
});
