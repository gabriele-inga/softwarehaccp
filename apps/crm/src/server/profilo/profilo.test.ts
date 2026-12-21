/** F-343: password, secondo fattore e codici di recupero dalla pagina (S-11, C-15). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connessioneCome,
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  passwordProva,
  primoPasso,
  registroDopo,
  ultimoProgressivo,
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

  it('due conferme insieme con lo stesso codice: una sola riesce (L-10)', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const p = await s.chiedi('POST', '/api/profilo/secondo-fattore/prepara', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    const { chiave } = p.json<{ chiave: string }>();
    const da = await ultimoProgressivo(s);
    const corpo = { codice: codiceIn(chiave, s.orologio()) };
    const risposte = await Promise.all(
      [1, 2, 3].map(() =>
        s.chiedi('POST', '/api/profilo/secondo-fattore/conferma', { cookie, corpo }),
      ),
    );
    expect(risposte.map((r) => r.statusCode).sort()).toEqual([200, 409, 409]);
    const cambi = (await registroDopo(s, da)).filter(
      (r) => r.azione === 'profilo.secondo_fattore_cambiato',
    );
    expect(cambi).toHaveLength(1);
    // I codici mostrati a chi è riuscito sono quelli che valgono davvero.
    const vinta = risposte.find((r) => r.statusCode === 200);
    const { cookie: sfida } = await primoPasso(s, op.email, op.password);
    const a = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: sfida,
      corpo: { codiceRecupero: vinta?.json<{ codiciRecupero: string[] }>().codiciRecupero[0] },
    });
    expect(a.statusCode).toBe(204);
  });

  it('secondo fattore azzerato dal server durante la conferma: l’azzeramento resta (L-10)', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const p = await s.chiedi('POST', '/api/profilo/secondo-fattore/prepara', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    const { chiave } = p.json<{ chiave: string }>();
    // Il comando tiene bloccata la riga dell'operatore; la conferma arriva intanto e aspetta.
    let conferma: ReturnType<ServizioProva['chiedi']> | undefined;
    await s.admin.begin(async (tx) => {
      await tx`
        update crm.operatore set totp_segreto = null, totp_attivato_il = null,
          totp_ultimo_passo = null where id = ${op.id}`;
      conferma = s.chiedi('POST', '/api/profilo/secondo-fattore/conferma', {
        cookie,
        corpo: { codice: codiceIn(chiave, s.orologio()) },
      });
      void conferma.then(() => undefined);
      // Finché la conferma non è in attesa del blocco, l'azzeramento non si conclude.
      for (let i = 0; i < 200; i++) {
        const [b] = await tx<{ n: number }[]>`
          select count(*)::int as n from pg_catalog.pg_locks where not granted`;
        if ((b?.n ?? 0) > 0) return;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error('la conferma non è mai arrivata al blocco');
    });
    expect((await conferma)?.statusCode).toBe(409);
    const [o] = await s.admin<{ totp_segreto: string | null }[]>`
      select totp_segreto from crm.operatore where id = ${op.id}`;
    expect(o?.totp_segreto).toBeNull();
  });

  it('nuovo secondo fattore: 12 codici sbagliati insieme, se ne provano 5 (L-19)', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const p = await s.chiedi('POST', '/api/profilo/secondo-fattore/prepara', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    const giusto = codiceIn(p.json<{ chiave: string }>().chiave, s.orologio());
    const prova = (codice: string) =>
      s.chiedi('POST', '/api/profilo/secondo-fattore/conferma', { cookie, corpo: { codice } });
    const da = await ultimoProgressivo(s);
    const sbagliato = giusto === '000000' ? '111111' : '000000';
    const esiti = await Promise.all([...Array<string>(12).fill(sbagliato), giusto].map(prova));
    const errate = (await registroDopo(s, da)).filter(
      (r) => r.azione === 'profilo.conferma_errata',
    );
    expect(errate).toHaveLength(5);
    expect(esiti.at(-1)?.statusCode).toBe(401);
  });

  it('una conferma mentre un’altra richiesta chiude la sessione: nessun blocco a vicenda (L-19)', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const altra = await connessioneCome('crm_app');
    let conferma: Promise<{ statusCode: number }> | undefined;
    try {
      // Come l'uscita: prima la sessione, poi la riga di registro (chiave esterna sull'operatore).
      await altra.begin(async (tx) => {
        await tx`update crm.sessione set chiusa_il = now(), motivo_chiusura = 'uscita'
          where operatore_id = ${op.id} and chiusa_il is null`;
        conferma = s.chiedi('POST', '/api/aziende/esporta', {
          cookie,
          corpo: { codice: op.codice() },
        });
        // La conferma ha già preso l'operatore e aspetta la sessione.
        await expect
          .poll(
            async () =>
              (
                await s.admin`select 1 from pg_stat_activity
                  where wait_event_type = 'Lock' and query like '%crm.sessione%'`
              ).length,
          )
          .toBe(1);
        await tx`insert into crm.registro (attore, operatore_id, azione)
          values ('operatore', ${op.id}, 'sessione.chiusa')`;
      });
      expect((await conferma)?.statusCode).toBe(401);
    } finally {
      await altra.end();
    }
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
