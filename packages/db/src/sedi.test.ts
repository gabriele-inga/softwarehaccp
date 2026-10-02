/** Sedi e locali (F-018) su PostgreSQL reale con `app_user`: isolamento tenant e sede. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';
import {
  contaSediAttive,
  creaLocale,
  creaSede,
  elencoLocali,
  elencoSedi,
  leggiSede,
  modificaSede,
  riordinaLocali,
} from './sedi.js';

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

const ctx = (tenantId: string, sedi: ContestoTenant['sedi'] = '*'): ContestoTenant => ({
  tenantId,
  userId: U,
  sedi,
});
const campi = (nome: string) => ({
  nome,
  indirizzo: null,
  comune: null,
  provincia: null,
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  giorniIspezione: null,
});

describe('sedi e locali', () => {
  it('isolamento tenant e sede; archiviate escluse dal conteggio', async () => {
    const [s1, s2] = await withTenant(conn.db, ctx(A), async (tx) => [
      await creaSede(tx, A, campi('Via Roma')),
      await creaSede(tx, A, campi('Via Milano')),
    ]);
    if (!s1 || !s2) throw new Error('sedi mancanti');
    expect(await withTenant(conn.db, ctx(B), (tx) => elencoSedi(tx))).toEqual([]);
    expect(await withTenant(conn.db, ctx(B), (tx) => leggiSede(tx, s1.id))).toBeNull();
    // Utente limitato alla sede 1: non vede la sede 2 né i suoi locali.
    const soloS1 = ctx(A, [s1.id]);
    expect((await withTenant(conn.db, soloS1, (tx) => elencoSedi(tx))).map((s) => s.nome)).toEqual([
      'Via Roma',
    ]);
    await withTenant(conn.db, ctx(A), (tx) => creaLocale(tx, A, s2.id, 'Cucina'));
    expect(await withTenant(conn.db, soloS1, (tx) => elencoLocali(tx, s2.id))).toEqual([]);
    await expect(
      withTenant(conn.db, soloS1, (tx) => creaLocale(tx, A, s2.id, 'Magazzino')),
    ).rejects.toThrow();

    expect(await withTenant(conn.db, ctx(A), (tx) => contaSediAttive(tx))).toBe(2);
    await withTenant(conn.db, ctx(A), (tx) =>
      modificaSede(tx, s2.id, { archiviataIl: new Date() }),
    );
    expect(await withTenant(conn.db, ctx(A), (tx) => contaSediAttive(tx))).toBe(1);
    expect(
      (await withTenant(conn.db, ctx(A), (tx) => elencoSedi(tx, true))).map((s) => s.nome),
    ).toEqual(['Via Milano', 'Via Roma']);
  });

  it('locali in coda e riordinabili solo con l’elenco completo', async () => {
    const s = await withTenant(conn.db, ctx(A), (tx) => creaSede(tx, A, campi('Sede locali')));
    const [cucina, sala, magazzino] = await withTenant(conn.db, ctx(A), async (tx) => [
      await creaLocale(tx, A, s.id, 'Cucina'),
      await creaLocale(tx, A, s.id, 'Sala'),
      await creaLocale(tx, A, s.id, 'Magazzino'),
    ]);
    if (!cucina || !sala || !magazzino) throw new Error('locali mancanti');
    const nomi = () =>
      withTenant(conn.db, ctx(A), async (tx) => (await elencoLocali(tx, s.id)).map((l) => l.nome));
    expect(await nomi()).toEqual(['Cucina', 'Sala', 'Magazzino']);
    expect(
      await withTenant(conn.db, ctx(A), (tx) =>
        riordinaLocali(tx, s.id, [magazzino.id, cucina.id]),
      ),
    ).toBe(false);
    expect(
      await withTenant(conn.db, ctx(A), (tx) =>
        riordinaLocali(tx, s.id, [magazzino.id, cucina.id, sala.id]),
      ),
    ).toBe(true);
    expect(await nomi()).toEqual(['Magazzino', 'Cucina', 'Sala']);
  });

  it('un locale non si collega alla sede di un altro tenant', async () => {
    const sB = await withTenant(conn.db, ctx(B), (tx) => creaSede(tx, B, campi('Sede B')));
    await expect(
      withTenant(conn.db, ctx(A), (tx) => creaLocale(tx, A, sB.id, 'X')),
    ).rejects.toThrow();
  });
});
