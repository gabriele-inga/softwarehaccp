/** Elenco dei tenant per i job di sistema (F-126), su PostgreSQL reale con `app_user`. */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { tenantDaElaborare } from './tenant-attivi.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;
const stati = ['prova', 'attivo', 'sospeso', 'disdetto'] as const;
const ids = Object.fromEntries(stati.map((s) => [s, randomUUID()])) as Record<
  (typeof stati)[number],
  string
>;

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  for (const s of stati) {
    await admin`insert into tenant (id, ragione_sociale, stato)
      values (${ids[s]}, ${`Tenant ${s}`}, ${s})`;
  }
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('tenantDaElaborare', () => {
  it('restituisce i tenant non disdetti ed esclude i disdetti', async () => {
    const elenco = await tenantDaElaborare(conn.db);
    expect(elenco).toEqual(expect.arrayContaining([ids.prova, ids.attivo, ids.sospeso]));
    expect(elenco).not.toContain(ids.disdetto);
  });

  it('non dà ad app_user la lettura della tabella tenant fuori contesto', async () => {
    const righe = await conn.db.execute(sql`select id from tenant`);
    expect(righe).toHaveLength(0);
  });

  it('espone solo gli id', async () => {
    const [riga] = await conn.db.execute(sql`select * from tenant_da_elaborare() limit 1`);
    expect(Object.keys(riga ?? {})).toEqual(['tenant_da_elaborare']);
  });

  it('PUBLIC non può eseguire la funzione', async () => {
    const [r] = await admin<{ ok: boolean }[]>`
      select has_function_privilege('public', 'tenant_da_elaborare()', 'execute') as ok`;
    expect(r?.ok).toBe(false);
  });
});
