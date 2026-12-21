/**
 * F-343, L-26: una conferma in fila mentre password o secondo fattore cambiano. La verifica deve
 * valere per le credenziali di adesso, non per quelle lette all'arrivo della richiesta.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  passwordProva,
  registroDopo,
  ultimoProgressivo,
  type ServizioProva,
} from '../prova/aiuti.js';
import { cifra } from '../cripto.js';
import { nuovoSegreto } from '../totp.js';

let s: ServizioProva;

beforeAll(async () => {
  s = await creaServizioProva();
});
afterAll(async () => {
  await s.app.avvisi.finiti();
  await s.chiudi();
});

const ROTTE = [
  '/api/profilo/password',
  '/api/profilo/codici-recupero',
  '/api/profilo/secondo-fattore/prepara',
  '/api/aziende/esporta',
] as const;

describe.each(ROTTE)('%s', (url) => {
  it.each(['secondo fattore', 'password'])('intanto cambia: %s', async (cosa) => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    await s.app.avvisi.finiti();
    const da = await ultimoProgressivo(s);
    const corpo = {
      codice: op.codice(),
      ...(url === '/api/aziende/esporta' ? {} : { passwordAttuale: op.password }),
      ...(url === '/api/profilo/password' ? { passwordNuova: passwordProva() } : {}),
    };
    const segreto = cifra(s.config.chiaveSegreti, nuovoSegreto(), op.id);
    const hash = await s.admin<{ h: string }[]>`
      select password_hash || 'x' as h from crm.operatore where id = ${op.id}`;
    let risposta: Promise<{ statusCode: number }> | undefined;
    await s.admin.begin(async (tx) => {
      if (cosa === 'password') {
        await tx`update crm.operatore set password_hash = ${hash[0]?.h ?? ''} where id = ${op.id}`;
      } else {
        await tx`update crm.operatore set totp_segreto = ${segreto} where id = ${op.id}`;
      }
      risposta = s.chiedi('POST', url, { cookie, corpo });
      void risposta.then(() => undefined);
      // Le credenziali nuove si confermano solo quando la richiesta è in fila.
      for (let i = 0; i < 200; i++) {
        const [b] = await tx<{ n: number }[]>`
          select count(*)::int as n from pg_catalog.pg_locks where not granted`;
        if ((b?.n ?? 0) > 0) return;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('la richiesta non è mai arrivata al blocco');
    });
    expect((await risposta)?.statusCode).toBe(401);
    // Niente è successo: né l'azione, né un tentativo contato, né il codice consumato.
    expect((await registroDopo(s, da)).filter((r) => r.operatore_id === op.id)).toEqual([]);
    const [dopo] = await s.admin`
      select s.conferme_fallite as fallite, s.chiusa_il as chiusa
      from crm.sessione s where s.operatore_id = ${op.id}`;
    expect(dopo).toEqual({ fallite: 0, chiusa: null });
  });
});
