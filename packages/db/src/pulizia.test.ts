/** Pulizia di sessioni e token di verifica scaduti (F-120), su PostgreSQL reale con `app_user`. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { eliminaAuthScadute } from './pulizia.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

/** Inserisce una sessione e un token che scadono a `scadenza` (espressione SQL su `now()`). */
async function inserisci(utenteId: string, etichetta: string, scadenza: string): Promise<void> {
  await admin.unsafe(
    `insert into sessione (utente_id, token, scade_il) values ($1, $2, ${scadenza})`,
    [utenteId, `${utenteId}-${etichetta}`],
  );
  await admin.unsafe(
    `insert into verifica_auth (identificatore, valore, scade_il) values ($1, $2, ${scadenza})`,
    [utenteId, etichetta],
  );
}

async function rimaste(utenteId: string): Promise<{ sessioni: string[]; verifiche: string[] }> {
  const s = await admin<{ token: string }[]>`
    select token from sessione where utente_id = ${utenteId} order by token`;
  const v = await admin<{ valore: string }[]>`
    select valore from verifica_auth where identificatore = ${utenteId} order by valore`;
  return {
    sessioni: s.map((r) => r.token.slice(utenteId.length + 1)),
    verifiche: v.map((r) => r.valore),
  };
}

describe('eliminaAuthScadute', () => {
  it('elimina solo le righe scadute oltre la soglia', async () => {
    const utenteId = randomUUID();
    await admin`insert into utente (id, email) values (${utenteId}, ${`${utenteId}@esempio.test`})`;
    await inserisci(utenteId, 'valida', `now() + interval '1 day'`);
    await inserisci(utenteId, 'scaduta-ieri', `now() - interval '1 day'`);
    await inserisci(utenteId, 'scaduta-29g', `now() - interval '29 days'`);
    await inserisci(utenteId, 'scaduta-31g', `now() - interval '31 days'`);
    await inserisci(utenteId, 'scaduta-1-anno', `now() - interval '1 year'`);

    // ESEMPIO – 30 giorni come in docs/10; il valore reale è configurabile.
    const esito = await eliminaAuthScadute(conn.db, 30);

    expect(esito.sessioni).toBeGreaterThanOrEqual(2);
    expect(esito.verifiche).toBeGreaterThanOrEqual(2);
    const attese = ['scaduta-29g', 'scaduta-ieri', 'valida'];
    expect(await rimaste(utenteId)).toEqual({ sessioni: attese, verifiche: attese });

    // Seconda esecuzione: nulla da eliminare per questo utente, nessun errore.
    await eliminaAuthScadute(conn.db, 30);
    expect(await rimaste(utenteId)).toEqual({ sessioni: attese, verifiche: attese });
  });

  it('rispetta una soglia diversa', async () => {
    const utenteId = randomUUID();
    await admin`insert into utente (id, email) values (${utenteId}, ${`${utenteId}@esempio.test`})`;
    await inserisci(utenteId, 'scaduta-3g', `now() - interval '3 days'`);
    await inserisci(utenteId, 'scaduta-10g', `now() - interval '10 days'`);

    await eliminaAuthScadute(conn.db, 7);
    expect(await rimaste(utenteId)).toEqual({
      sessioni: ['scaduta-3g'],
      verifiche: ['scaduta-3g'],
    });
  });

  it('rifiuta soglie non valide senza eliminare nulla', async () => {
    for (const g of [0, -1, 1.5, Number.NaN]) {
      await expect(eliminaAuthScadute(conn.db, g)).rejects.toThrow();
    }
  });
});
