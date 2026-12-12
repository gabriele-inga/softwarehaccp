/** Matrice della contaminazione crociata (F-321) su PostgreSQL reale: solo righe attive della sede. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiContaminazione } from './export-contaminazione.js';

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

describe('contaminazione crociata', () => {
  it('righe attive della sede con etichette leggibili', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const altra = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'Cucina'), (${altra}, ${tenantId}, 'Bar')`;
    const prodotto = randomUUID();
    // ESEMPIO – valore dimostrativo (F-323)
    await admin`insert into prodotto_pulizia (id, tenant_id, nome, tipo, dosaggio) values (${prodotto}, ${tenantId}, 'Sanificante', 'sanificante', '20 ml per litro')`;
    await admin`insert into contaminazione_crociata (tenant_id, sede_id, sorgente, destinazione, tipo, allergeni, categoria_pericolo, misure, responsabile, attiva, prodotto_pulizia_id) values
      (${tenantId}, ${sede}, 'Farina', 'Senza glutine', 'allergene', ${['glutine']}, 'allergene', ${['pulizia']}, 'Cuoco', true, ${prodotto}),
      (${tenantId}, ${sede}, 'Vecchia', 'X', 'altro', ${[]}, 'altro', ${['altro']}, null, false, null),
      (${tenantId}, ${altra}, 'Altra sede', 'X', 'altro', ${[]}, 'altro', ${['altro']}, null, true, null)`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiContaminazione(tx, sede),
    );
    expect(d.righe).toEqual([
      {
        sorgente: 'Farina',
        destinazione: 'Senza glutine',
        tipo: 'Allergene → altro',
        allergeni: ['Cereali contenenti glutine'],
        pericolo: 'Allergene',
        misure: ['pulizia e controllo dei residui'],
        descrizioneMisure: null,
        responsabile: 'Cuoco',
        pulizia: null,
        prodotto: 'Sanificante, 20 ml per litro',
      },
    ]);
  });
});
