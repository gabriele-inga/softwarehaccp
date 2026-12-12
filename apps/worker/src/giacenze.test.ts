/**
 * Avvisi sulle giacenze etichettate (F-146) su PostgreSQL reale: anticipo dell'azienda (nessun
 * default), una notifica per soglia e per scadenza, giorno contato a Roma, chiuse escluse.
 */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobGiacenze, NOME_GIACENZE_TENANT } from './giacenze.js';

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
  const job = jobGiacenze(() => adesso).find(
    (j) => j.nome === NOME_GIACENZE_TENANT,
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

describe('giacenze (F-146)', () => {
  it('avvisa in scadenza e scaduto una volta per scadenza, nel giorno di Roma', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    const utenteId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    await admin`insert into utente (id, email, nome) values (${utenteId}, ${`${utenteId}@x.it`}, 'U')`;
    const giacenza = async (nome: string, scadenza: string | null, stato = 'in_giacenza') => {
      const prep = randomUUID();
      const id = randomUUID();
      await admin`insert into preparazione (id, tenant_id, sede_id, nome, lotto_interno, preparata_il, creato_da)
        values (${prep}, ${tenantId}, ${sedeId}, ${nome}, ${`L-${nome}`}, now(), ${utenteId})`;
      await admin`insert into giacenza_etichettata (id, tenant_id, sede_id, preparazione_id, scadenza,
          stato, chiusa_il)
        values (${id}, ${tenantId}, ${sedeId}, ${prep}, ${scadenza}, ${stato},
          ${stato === 'in_giacenza' ? null : new Date()})`;
      return id;
    };
    const ragu = await giacenza('Ragù', '2026-12-12');
    await giacenza('Pesto', null);
    await giacenza('Brodo', '2026-12-01', 'eliminata');
    const notifiche = async () =>
      (
        await admin<{ chiave: string; titolo: string }[]>`
          select chiave, titolo from notifica_outbox where tenant_id = ${tenantId} order by creata_il, chiave`
      ).map((n) => n.chiave);

    // 11 dicembre, ore 23:30 a Roma: senza anticipo nessun avviso prima della scadenza.
    const sera = new Date('2026-12-11T22:30:00Z');
    await esegui(tenantId, sera);
    expect(await notifiche()).toEqual([]);
    // ESEMPIO – valore dimostrativo: un giorno di anticipo scelto dall'azienda.
    await admin`insert into impostazioni_giacenze (tenant_id, preavviso_giorni) values (${tenantId}, 1)`;
    await esegui(tenantId, sera);
    await esegui(tenantId, sera);
    expect(await notifiche()).toEqual([`giacenza:${ragu}:2026-12-12:in_scadenza`]);
    // 12 dicembre 23:30 UTC = 13 dicembre 00:30 a Roma: scaduta (una volta sola).
    const dopo = new Date('2026-12-12T23:30:00Z');
    await esegui(tenantId, dopo);
    await esegui(tenantId, dopo);
    expect(await notifiche()).toEqual([
      `giacenza:${ragu}:2026-12-12:in_scadenza`,
      `giacenza:${ragu}:2026-12-12:scaduto`,
    ]);
    const [n] = await admin<{ titolo: string; corpo: string; link: string }[]>`
      select titolo, corpo, link from notifica_outbox
       where tenant_id = ${tenantId} and evento = 'giacenza.scaduta'`;
    expect(n).toEqual({
      titolo: 'Alimento scaduto: Ragù',
      corpo: 'Lotto L-Ragù — da consumare entro il 12/12/2026',
      link: `/t/${tenantId}/giacenze`,
    });
    // Una nuova stampa con un'altra data riapre gli avvisi.
    await admin`update giacenza_etichettata set scadenza = '2026-12-13' where id = ${ragu}`;
    await esegui(tenantId, dopo);
    expect((await notifiche()).at(-1)).toBe(`giacenza:${ragu}:2026-12-13:in_scadenza`);
  });
});
