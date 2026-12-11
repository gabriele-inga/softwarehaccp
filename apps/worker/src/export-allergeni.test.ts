/** Matrice allergeni (F-303) su PostgreSQL reale: dati del PDF per le ricette attive. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiMatriceAllergeni } from './export-allergeni.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

beforeAll(() => {
  conn = creaDb(url, { max: 2 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('matrice allergeni', () => {
  it('ricette attive con gli allergeni propagati; altre aziende escluse', async () => {
    const tenantId = randomUUID();
    const altro = randomUUID();
    const latte = randomUUID();
    const crema = randomUUID();
    const torta = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Pasticceria'), (${altro}, 'Altra')`;
    await admin`insert into materia_prima (id, tenant_id, nome) values (${latte}, ${tenantId}, 'Latte')`;
    await admin`insert into materia_prima_scheda (tenant_id, materia_prima_id, allergeni, tracce)
      values (${tenantId}, ${latte}, ${['latte']}, ${['uova']})`;
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values
      (${crema}, ${tenantId}, 'Crema', 'semilavorato'), (${torta}, ${tenantId}, 'Torta', 'prodotto')`;
    await admin`insert into ricetta (tenant_id, nome, attiva) values (${tenantId}, 'Vecchia', false), (${altro}, 'Segreta', true)`;
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, sotto_ricetta_id, quantita, unita)
      values (${tenantId}, ${crema}, 0, ${latte}, null, 1, 'l'),
             (${tenantId}, ${torta}, 0, null, ${crema}, 100, 'g')`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiMatriceAllergeni(tx),
    );
    expect(d.allergeni).toHaveLength(14);
    expect(d.righe).toEqual([
      {
        nome: 'Crema',
        tipo: 'semilavorato',
        contiene: ['latte'],
        tracce: ['uova'],
        completo: true,
      },
      { nome: 'Torta', tipo: 'prodotto', contiene: ['latte'], tracce: ['uova'], completo: true },
    ]);
  });
});
