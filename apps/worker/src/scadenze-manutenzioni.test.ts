/** Scadenze delle manutenzioni (F-157) su PostgreSQL reale: una notifica per scadenza. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import {
  jobScadenzeManutenzioni,
  NOME_SCADENZE_MANUTENZIONI_TENANT,
} from './scadenze-manutenzioni.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function esegui(tenantId: string, adesso: Date) {
  const job = jobScadenzeManutenzioni(() => adesso).find(
    (j) => j.nome === NOME_SCADENZE_MANUTENZIONI_TENANT,
  ) as DefinizioneJob<{ tenantId: string }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.resolve(null),
  };
  await job.esegui({ tenantId }, ctx);
}

describe('scadenze-manutenzioni', () => {
  it('notifica i piani scaduti una sola volta per scadenza; non i futuri né i disattivati', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    const attrezzatura = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    await admin`insert into attrezzatura (id, tenant_id, sede_id, nome)
      values (${attrezzatura}, ${tenantId}, ${sedeId}, 'Frigo')`;
    const piano = async (prossima: string, attivo = true) => {
      const id = randomUUID();
      await admin`insert into manutenzione_piano (id, tenant_id, sede_id, attrezzatura_id,
          descrizione, frequenza, prossima_il, attivo)
        values (${id}, ${tenantId}, ${sedeId}, ${attrezzatura}, 'Pulizia',
          ${admin.json({ ogni: 1, unita: 'mesi' })}, ${prossima}, ${attivo})`;
      return id;
    };
    const scaduto = await piano('2026-09-30');
    await piano('2026-10-05');
    await piano('2026-09-01', false);
    const notifiche = async () =>
      admin<{ chiave: string; titolo: string }[]>`
        select chiave, titolo from notifica_outbox where tenant_id = ${tenantId} order by chiave`;

    const ora = new Date('2026-10-02T10:00:00Z');
    await esegui(tenantId, ora);
    await esegui(tenantId, ora);
    expect(await notifiche()).toEqual([
      { chiave: `manut:${scaduto}:2026-09-30`, titolo: 'Manutenzione scaduta: Frigo' },
    ]);
    // Un intervento sposta la scadenza: alla nuova scadenza passata si notifica di nuovo.
    await admin`update manutenzione_piano set prossima_il = '2026-10-01' where id = ${scaduto}`;
    await esegui(tenantId, ora);
    expect((await notifiche()).map((n) => n.chiave)).toEqual([
      `manut:${scaduto}:2026-09-30`,
      `manut:${scaduto}:2026-10-01`,
    ]);
  });

  it('anticipo dalla regola di notifica (F-067): avviso "in scadenza" prima della data', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    const attrezzatura = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    await admin`insert into attrezzatura (id, tenant_id, sede_id, nome)
      values (${attrezzatura}, ${tenantId}, ${sedeId}, 'Forno')`;
    const id = randomUUID();
    await admin`insert into manutenzione_piano (id, tenant_id, sede_id, attrezzatura_id,
        descrizione, frequenza, prossima_il)
      values (${id}, ${tenantId}, ${sedeId}, ${attrezzatura}, 'Taratura',
        ${admin.json({ ogni: 1, unita: 'mesi' })}, '2026-10-05')`;
    const ora = new Date('2026-10-02T10:00:00Z');
    await esegui(tenantId, ora);
    expect((await admin`select 1 from notifica_outbox where tenant_id = ${tenantId}`).length).toBe(
      0,
    );
    // ESEMPIO – anticipo di 7 giorni scelto solo per la prova.
    await admin`insert into regola_notifica (tenant_id, evento, ruoli, anticipo_minuti)
      values (${tenantId}, 'manutenzione.scaduta', '{admin}', ${7 * 1440})`;
    await esegui(tenantId, ora);
    const righe = await admin<{ titolo: string }[]>`
      select titolo from notifica_outbox where tenant_id = ${tenantId}`;
    expect(righe.map((r) => r.titolo)).toEqual(['Manutenzione in scadenza: Forno']);
  });
});
