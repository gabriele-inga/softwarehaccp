/** File e allegati (F-012): RLS per tenant e sede, due fasi, su PostgreSQL reale con `app_user`. */
import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';
import {
  confermaFile,
  eliminaFileInAttesa,
  inserisciFileInAttesa,
  leggiFile,
  type NuovoFile,
} from './file.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;

const A = randomUUID();
const B = randomUUID();
const SEDE_A1 = randomUUID();
const SEDE_A2 = randomUUID();
const SEDE_B1 = randomUUID();
const UTENTE = randomUUID();

const ctx = (tenantId: string, sedi: ContestoTenant['sedi'] = '*'): ContestoTenant => ({
  tenantId,
  userId: UTENTE,
  sedi,
});

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A'), (${B}, 'B')`;
  await admin`insert into sede (id, tenant_id, nome) values
    (${SEDE_A1}, ${A}, 'A1'), (${SEDE_A2}, ${A}, 'A2'), (${SEDE_B1}, ${B}, 'B1')`;
  await admin`insert into utente (id, email) values (${UTENTE}, ${`${UTENTE}@esempio.test`})`;
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

function nuovo(tenantId: string, sedeId: string | null): NuovoFile {
  const id = randomUUID();
  return {
    id,
    tenantId,
    sedeId,
    funzionalita: 'registri',
    chiaveStorage: `t/${tenantId}/${id}`,
    nomeOriginale: 'foto.jpg',
    mime: 'image/jpeg',
    dimensione: 10,
    sha256: createHash('sha256').update(id).digest('hex'),
    caricatoDa: UTENTE,
  };
}

describe('file', () => {
  it('visibile solo nel proprio tenant e nelle sedi in ambito', async () => {
    const aziendale = nuovo(A, null);
    const diA1 = nuovo(A, SEDE_A1);
    await withTenant(conn.db, ctx(A), async (tx) => {
      await inserisciFileInAttesa(tx, aziendale);
      await inserisciFileInAttesa(tx, diA1);
    });

    expect(await withTenant(conn.db, ctx(B), (tx) => leggiFile(tx, diA1.id))).toBeNull();
    expect(await withTenant(conn.db, ctx(B), (tx) => leggiFile(tx, aziendale.id))).toBeNull();
    // Chi ha solo la sede A2 non vede i file di A1, ma vede quelli aziendali.
    const soloA2 = ctx(A, [SEDE_A2]);
    expect(await withTenant(conn.db, soloA2, (tx) => leggiFile(tx, diA1.id))).toBeNull();
    expect((await withTenant(conn.db, soloA2, (tx) => leggiFile(tx, aziendale.id)))?.id).toBe(
      aziendale.id,
    );
    expect((await withTenant(conn.db, ctx(A), (tx) => leggiFile(tx, diA1.id)))?.stato).toBe(
      'in_attesa',
    );
  });

  it('non si inserisce per un altro tenant, né con la sede di un altro tenant', async () => {
    await expect(
      withTenant(conn.db, ctx(A), (tx) => inserisciFileInAttesa(tx, nuovo(B, null))),
    ).rejects.toThrow();
    await expect(
      withTenant(conn.db, ctx(A), (tx) => inserisciFileInAttesa(tx, nuovo(A, SEDE_B1))),
    ).rejects.toThrow();
    await expect(
      withTenant(conn.db, ctx(A, [SEDE_A2]), (tx) => inserisciFileInAttesa(tx, nuovo(A, SEDE_A1))),
    ).rejects.toThrow();
  });

  it('conferma una sola volta; si elimina solo se non confermato', async () => {
    const f = nuovo(A, SEDE_A1);
    await withTenant(conn.db, ctx(A), async (tx) => {
      await inserisciFileInAttesa(tx, f);
      expect((await confermaFile(tx, f.id))?.stato).toBe('caricato');
      expect(await confermaFile(tx, f.id)).toBeNull();
      expect(await eliminaFileInAttesa(tx, f.id)).toBe(false);
    });
    const g = nuovo(A, null);
    await withTenant(conn.db, ctx(A), async (tx) => {
      await inserisciFileInAttesa(tx, g);
      expect(await eliminaFileInAttesa(tx, g.id)).toBe(true);
    });
    // Da un altro tenant nemmeno la conferma.
    const h = nuovo(A, null);
    await withTenant(conn.db, ctx(A), (tx) => inserisciFileInAttesa(tx, h));
    expect(await withTenant(conn.db, ctx(B), (tx) => confermaFile(tx, h.id))).toBeNull();
  });

  it('SHA-256 e dimensione validati dal DB', async () => {
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        inserisciFileInAttesa(tx, { ...nuovo(A, null), sha256: 'x' }),
      ),
    ).rejects.toThrow();
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        inserisciFileInAttesa(tx, { ...nuovo(A, null), dimensione: 0 }),
      ),
    ).rejects.toThrow();
  });
});

describe('allegato', () => {
  it('visibile solo se è visibile il suo file', async () => {
    const f = nuovo(A, SEDE_A1);
    const allegatoId = randomUUID();
    await withTenant(conn.db, ctx(A), async (tx) => {
      await inserisciFileInAttesa(tx, f);
      await tx.execute(sql`insert into allegato (id, tenant_id, file_id, entita_tipo, entita_id, creato_da)
        values (${allegatoId}, ${A}, ${f.id}, 'registrazione', ${randomUUID()}, ${UTENTE})`);
    });
    const conta = (c: ContestoTenant) =>
      withTenant(conn.db, c, async (tx) => {
        const r = await tx.execute<{ n: number }>(
          sql`select count(*)::int as n from allegato where id = ${allegatoId}`,
        );
        return r[0]?.n;
      });
    expect(await conta(ctx(A))).toBe(1);
    expect(await conta(ctx(A, [SEDE_A2]))).toBe(0);
    expect(await conta(ctx(B))).toBe(0);
    // Un allegato non può puntare a un file di un altro tenant.
    const diB = nuovo(B, null);
    await withTenant(conn.db, ctx(B), (tx) => inserisciFileInAttesa(tx, diB));
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        tx.execute(sql`insert into allegato (tenant_id, file_id, entita_tipo, entita_id, creato_da)
          values (${A}, ${diB.id}, 'registrazione', ${randomUUID()}, ${UTENTE})`),
      ),
    ).rejects.toThrow();
  });
});
