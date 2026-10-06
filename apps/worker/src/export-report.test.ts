/** Confronto tra sedi (F-099) su PostgreSQL reale: totali per periodo e sedi indicate. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiConfronto } from './export-report.js';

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

describe('confronto tra sedi', () => {
  it('NC del periodo e del confronto; solo le sedi indicate', async () => {
    const tenantId = randomUUID();
    const s1 = randomUUID();
    const s2 = randomUUID();
    const utente = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${s1}, ${tenantId}, 'Via Roma'), (${s2}, ${tenantId}, 'Via Po')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Anna')`;
    await admin`insert into non_conformita (tenant_id, sede_id, codice, origine, titolo, rilevata_il, rilevata_da)
      values (${tenantId}, ${s1}, 'NC-1', 'manuale', 'A', '2026-09-10T10:00:00Z', ${utente}),
             (${tenantId}, ${s1}, 'NC-2', 'manuale', 'B', '2026-09-11T10:00:00Z', ${utente}),
             (${tenantId}, ${s1}, 'NC-3', 'manuale', 'C', '2026-08-10T10:00:00Z', ${utente}),
             (${tenantId}, ${s2}, 'NC-4', 'manuale', 'D', '2026-09-10T10:00:00Z', ${utente})`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiConfronto(
        tx,
        {
          dal: '2026-09-01',
          al: '2026-09-30',
          confrontoDal: '2026-08-01',
          confrontoAl: '2026-08-31',
          sedi: [s1],
        },
        new Date('2026-10-06T10:00:00Z'),
      ),
    );
    expect(d.sedi.map((s) => [s.nome, s.periodo.ncAperte, s.confronto.ncAperte])).toEqual([
      ['Via Roma', 2, 1],
    ]);
    expect(d.totale.periodo.ncAperte).toBe(2);
    expect(d.sedi[0]?.periodo.indice).toBeNull();
  });
});
