/** F-343: password, secondo fattore e codici di recupero dalla pagina (S-11, C-15). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  passwordProva,
  primoPasso,
  type ServizioProva,
} from '../prova/aiuti.js';
import { codiceIn } from '../totp.js';

let s: ServizioProva;

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
});
afterAll(async () => {
  await s.chiudi();
});

const conferma = { codice: 'CONFERMA_ERRATA' };

describe('profilo', () => {
  it('cambio password: chiude le altre sessioni, avvisa; il codice non vale due volte (C-15)', async () => {
    const op = await creaOperatoreAttivato(s);
    const mia = await entra(s, op);
    const altra = await entra(s, op, { browser: 'Altro browser' });
    const nuova = passwordProva();
    const codice = op.codice();
    const r = await s.chiedi('POST', '/api/profilo/password', {
      cookie: mia,
      corpo: { passwordAttuale: op.password, passwordNuova: nuova, codice },
    });
    expect(r.statusCode).toBe(204);
    expect((await s.chiedi('GET', '/api/sessione', { cookie: mia })).statusCode).toBe(200);
    expect(
      (await s.chiedi('GET', '/api/sessione', { cookie: altra, browser: 'Altro browser' }))
        .statusCode,
    ).toBe(401);
    await s.app.avvisi.finiti();
    expect(s.email.some((m) => m.oggetto === 'Password del CRM cambiata')).toBe(true);

    // Stesso codice nella conferma successiva: rifiutato.
    const di_nuovo = await s.chiedi('POST', '/api/profilo/codici-recupero', {
      cookie: mia,
      corpo: { passwordAttuale: nuova, codice },
    });
    expect(di_nuovo.statusCode).toBe(403);
    expect(di_nuovo.json()).toEqual({ errore: expect.objectContaining(conferma) });
    s.orologio.prossimoCodice();
    await expect(entra(s, { ...op, password: nuova })).resolves.toMatch(/^__Host-/);
  });

  it('password attuale sbagliata: 403 CONFERMA_ERRATA; alla quinta la sessione si chiude', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    for (let i = 0; i < 5; i++) {
      const r = await s.chiedi('POST', '/api/profilo/codici-recupero', {
        cookie,
        corpo: { passwordAttuale: 'non è quella giusta', codice: op.codice() },
      });
      expect(r.statusCode).toBe(403);
    }
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(401);
  });

  it('codici di recupero rigenerati: i vecchi non valgono più', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const r = await s.chiedi('POST', '/api/profilo/codici-recupero', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    expect(r.statusCode).toBe(200);
    const nuovi = r.json<{ codiciRecupero: string[] }>().codiciRecupero;
    expect(nuovi).toHaveLength(10);
    expect(nuovi).not.toContain(op.codiciRecupero[0]);
    for (const [codiceRecupero, atteso] of [
      [op.codiciRecupero[0] ?? '', 401],
      [nuovi[0] ?? '', 204],
    ] as const) {
      const { cookie: sfida } = await primoPasso(s, op.email, op.password);
      const a = await s.chiedi('POST', '/api/accesso/codice', {
        cookie: sfida,
        corpo: { codiceRecupero },
      });
      expect(a.statusCode).toBe(atteso);
    }
  });

  it('nuovo secondo fattore: prepara con conferma, conferma col nuovo codice, il vecchio non vale', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const p = await s.chiedi('POST', '/api/profilo/secondo-fattore/prepara', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    expect(p.statusCode).toBe(200);
    const nuovo = p.json<{ chiave: string; matrice: boolean[][] }>();
    expect(nuovo.matrice.length).toBeGreaterThan(20);
    const c = await s.chiedi('POST', '/api/profilo/secondo-fattore/conferma', {
      cookie,
      corpo: { codice: codiceIn(nuovo.chiave, s.orologio()) },
    });
    expect(c.statusCode).toBe(200);
    expect(c.json<{ codiciRecupero: string[] }>().codiciRecupero).toHaveLength(10);
    s.orologio.prossimoCodice();
    await expect(entra(s, op).catch(() => 'rifiutato')).resolves.toBe('rifiutato');
    s.orologio.prossimoCodice();
    await expect(
      entra(s, { ...op, codice: () => codiceIn(nuovo.chiave, s.orologio()) }),
    ).resolves.toMatch(/^__Host-/);
  });

  it('password nuova troppo corta o uguale: 400', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    for (const passwordNuova of ['corta', op.password]) {
      const r = await s.chiedi('POST', '/api/profilo/password', {
        cookie,
        corpo: { passwordAttuale: op.password, passwordNuova, codice: op.codice() },
      });
      expect(r.statusCode).toBe(400);
    }
  });
});
