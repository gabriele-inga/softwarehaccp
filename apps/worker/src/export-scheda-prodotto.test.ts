/** Schede prodotto (F-322) su PostgreSQL reale: un prodotto o tutti quelli attivi. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiSchedeProdotto } from './export-scheda-prodotto.js';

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

describe('schede prodotto', () => {
  it('tutti i prodotti attivi in ordine di nome, con testi ed etichetta', async () => {
    const tenantId = randomUUID();
    const farina = randomUUID();
    const pane = randomUUID();
    const grissini = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Forno')`;
    await admin`insert into materia_prima (id, tenant_id, nome) values (${farina}, ${tenantId}, 'Farina')`;
    await admin`insert into materia_prima_scheda (tenant_id, materia_prima_id, allergeni, tracce)
      values (${tenantId}, ${farina}, ${['glutine']}, ${[]})`;
    await admin`insert into ricetta (id, tenant_id, nome) values (${pane}, ${tenantId}, 'Pane'), (${grissini}, ${tenantId}, 'Grissini')`;
    await admin`insert into ricetta (tenant_id, nome, tipo) values (${tenantId}, 'Lievito madre', 'semilavorato')`;
    await admin`insert into ricetta (tenant_id, nome, attiva) values (${tenantId}, 'Vecchio', false)`;
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, quantita, unita)
      values (${tenantId}, ${pane}, 0, ${farina}, 1, 'kg')`;
    await admin`insert into scheda_prodotto (tenant_id, ricetta_id, uso_previsto) values (${tenantId}, ${pane}, 'Consumo tal quale')`;
    await admin`insert into etichetta_prodotto (tenant_id, ricetta_id, giorni_durata, tipo_data) values (${tenantId}, ${pane}, 2, 'scadenza')`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiSchedeProdotto(tx, { ricettaId: null }),
    );
    expect(d.prodotti.map((p) => p.nome)).toEqual(['Grissini', 'Pane']);
    expect(d.prodotti[1]).toMatchObject({
      ingredienti: ['Farina'],
      contiene: ['Cereali contenenti glutine'],
      campi: { usoPrevisto: 'Consumo tal quale' },
      etichetta: { giorniDurata: 2 },
    });
    expect(d.prodotti[0]).toMatchObject({ etichetta: null, aggiornatoIl: null });
    const una = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiSchedeProdotto(tx, { ricettaId: pane }),
    );
    expect(una.prodotti.map((p) => p.nome)).toEqual(['Pane']);
  });
});
