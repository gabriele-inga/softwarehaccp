/** Modelli di registro (F-026) su PostgreSQL reale: versioni immutabili e isolamento tenant. */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';
import {
  campiVersione,
  creaModello,
  elencoModelli,
  leggiModello,
  modificaModello,
} from './modelli.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
let conn: ConnessioneDb;
const A = randomUUID();
const B = randomUUID();
const U = randomUUID();

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A'), (${B}, 'B')`;
  await admin`insert into utente (id, email) values (${U}, ${`${U}@esempio.test`})`;
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

const ctx = (tenantId: string): ContestoTenant => ({ tenantId, userId: U, sedi: '*' });
const v1 = [{ chiave: 't', etichetta: 'T', tipo: 'numero', obbligatorio: true }];
const v2 = [...v1, { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false }];

describe('modelli di registro', () => {
  it('ogni modifica dei campi crea una versione; le precedenti restano', async () => {
    const m = await withTenant(conn.db, ctx(A), (tx) =>
      creaModello(tx, {
        tenantId: A,
        tipo: 'temperatura',
        nome: 'Frigo',
        template: 'temperatura',
        campi: v1,
        creataDa: U,
      }),
    );
    expect(m).toMatchObject({ versione: 1, campi: v1, template: 'temperatura', attivo: true });
    const solaRinomina = await withTenant(conn.db, ctx(A), (tx) =>
      modificaModello(tx, m.id, { nome: 'Frigoriferi', creataDa: U }),
    );
    expect(solaRinomina?.dopo).toMatchObject({ nome: 'Frigoriferi', versione: 1 });
    const esito = await withTenant(conn.db, ctx(A), (tx) =>
      modificaModello(tx, m.id, { campi: v2, creataDa: U }),
    );
    expect(esito?.prima.versione).toBe(1);
    expect(esito?.dopo).toMatchObject({ versione: 2, campi: v2 });
    expect(await withTenant(conn.db, ctx(A), (tx) => campiVersione(tx, m.id, 1))).toEqual(v1);
  });

  it('le versioni non si modificano né si cancellano; isolamento tenant', async () => {
    const m = await withTenant(conn.db, ctx(A), (tx) =>
      creaModello(tx, {
        tenantId: A,
        tipo: 'personalizzato',
        nome: 'X',
        template: null,
        campi: v1,
        creataDa: U,
      }),
    );
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        tx.execute(
          sql`update modello_registro_versione set campi = '[]' where modello_id = ${m.id}`,
        ),
      ),
    ).rejects.toThrow();
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        tx.execute(sql`delete from modello_registro_versione where modello_id = ${m.id}`),
      ),
    ).rejects.toThrow();
    const [r] = await admin<{ n: number }[]>`
      select count(*)::int as n from modello_registro_versione where modello_id = ${m.id} and campi = ${admin.json(v1)}`;
    expect(r?.n).toBe(1);
    expect(await withTenant(conn.db, ctx(B), (tx) => leggiModello(tx, m.id))).toBeNull();
    expect(
      await withTenant(conn.db, ctx(B), (tx) =>
        modificaModello(tx, m.id, { nome: 'Y', creataDa: U }),
      ),
    ).toBeNull();
    expect((await withTenant(conn.db, ctx(B), (tx) => elencoModelli(tx))).length).toBe(0);
  });
});
