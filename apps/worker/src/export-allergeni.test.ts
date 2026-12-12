/** Matrice allergeni (F-303) su PostgreSQL reale: dati del PDF per le ricette attive. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiAllergeniMenu, datiMatriceAllergeni } from './export-allergeni.js';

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

  it('F-320: piatti del menu in ordine, con sostituzioni e la versione della richiesta', async () => {
    const tenantId = randomUUID();
    const farina = randomUUID();
    const pizza = randomUUID();
    const pane = randomUUID();
    const menu = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Pizzeria')`;
    await admin`insert into materia_prima (id, tenant_id, nome) values (${farina}, ${tenantId}, 'Farina')`;
    await admin`insert into materia_prima_scheda (tenant_id, materia_prima_id, allergeni, tracce)
      values (${tenantId}, ${farina}, ${['glutine']}, ${[]})`;
    await admin`insert into ricetta (id, tenant_id, nome) values
      (${pizza}, ${tenantId}, 'Pizza'), (${pane}, ${tenantId}, 'Pane')`;
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, quantita, unita)
      values (${tenantId}, ${pizza}, 0, ${farina}, 200, 'g')`;
    await admin`insert into menu_allergeni (id, tenant_id, nome, versione) values (${menu}, ${tenantId}, 'Carta', 3)`;
    await admin`insert into menu_allergeni_voce (tenant_id, menu_id, ricetta_id, posizione, sostituzioni)
      values (${tenantId}, ${menu}, ${pizza}, 0, 'Impasto di riso'), (${tenantId}, ${menu}, ${pane}, 1, null)`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiAllergeniMenu(tx, {
        menuId: menu,
        formato: 'scheda',
        versione: 3,
        stampatoIl: '2026-12-11T10:00:00.000Z',
      }),
    );
    expect(d).toMatchObject({ formato: 'scheda', menu: 'Carta', versione: 3 });
    expect(d.piatti).toEqual([
      {
        nome: 'Pizza',
        sostituzioni: 'Impasto di riso',
        contiene: ['glutine'],
        tracce: [],
        completo: true,
        ingredienti: [{ nome: 'Farina', allergeni: ['glutine'], tracce: [] }],
      },
      {
        nome: 'Pane',
        sostituzioni: null,
        contiene: [],
        tracce: [],
        // Senza composizione: da verificare, non «nessun allergene» (F-103).
        completo: false,
        ingredienti: [],
      },
    ]);
  });
});
