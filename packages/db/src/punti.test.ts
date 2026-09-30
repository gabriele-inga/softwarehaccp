/** Punti di controllo (F-028) su PostgreSQL reale: isolamento tenant e sede, QR, FK. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';
import { creaModello } from './modelli.js';
import { creaPunto, elencoPunti, leggiPunto, modificaPunto } from './punti.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
let conn: ConnessioneDb;
const A = randomUUID();
const B = randomUUID();
const S1 = randomUUID();
const S2 = randomUUID();
const SB = randomUUID();
const U = randomUUID();

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A'), (${B}, 'B')`;
  await admin`insert into sede (id, tenant_id, nome) values (${S1}, ${A}, 'S1'), (${S2}, ${A}, 'S2'), (${SB}, ${B}, 'SB')`;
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
const campi = {
  localeId: null,
  limiti: {},
  frequenza: null,
  apreNcAuto: false,
  azioniCorrettive: [],
  puntoCriticoCodice: null,
  attivo: true,
  configurato: false,
};

describe('punti di controllo', () => {
  it('QR univoco generato dal DB; isolamento tenant e sede', async () => {
    const [p1, p2] = await withTenant(conn.db, ctx(A), async (tx) => {
      const m = await creaModello(tx, {
        tenantId: A,
        tipo: 'temperatura',
        nome: 'T',
        template: null,
        campi: [],
        creataDa: U,
      });
      return [
        await creaPunto(tx, {
          ...campi,
          tenantId: A,
          sedeId: S1,
          modelloId: m.id,
          nome: 'Frigo 1',
        }),
        await creaPunto(tx, {
          ...campi,
          tenantId: A,
          sedeId: S2,
          modelloId: m.id,
          nome: 'Frigo 2',
        }),
      ];
    });
    if (!p1 || !p2) throw new Error('punti mancanti');
    expect(p1.qrToken).toMatch(/^[0-9a-f]{64}$/);
    expect(p1.qrToken).not.toBe(p2.qrToken);
    expect(await withTenant(conn.db, ctx(B), (tx) => leggiPunto(tx, p1.id))).toBeNull();
    expect(await withTenant(conn.db, ctx(A, [S1]), (tx) => leggiPunto(tx, p2.id))).toBeNull();
    expect(await withTenant(conn.db, ctx(A, [S1]), (tx) => elencoPunti(tx, S2))).toEqual([]);
    expect(
      await withTenant(conn.db, ctx(A, [S1]), (tx) => modificaPunto(tx, p2.id, S2, { nome: 'X' })),
    ).toBeNull();
    expect(
      await withTenant(conn.db, ctx(A), (tx) => modificaPunto(tx, p1.id, S2, { nome: 'X' })),
    ).toBeNull();
  });

  it('modello e sede devono essere dello stesso tenant', async () => {
    const mB = await withTenant(conn.db, ctx(B), (tx) =>
      creaModello(tx, {
        tenantId: B,
        tipo: 'temperatura',
        nome: 'T',
        template: null,
        campi: [],
        creataDa: U,
      }),
    );
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        creaPunto(tx, { ...campi, tenantId: A, sedeId: S1, modelloId: mB.id, nome: 'X' }),
      ),
    ).rejects.toThrow();
  });
});
