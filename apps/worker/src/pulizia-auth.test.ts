/** Job di pulizia di sessioni e token scaduti (F-120) eseguito dal worker su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiConfigWorker } from './config.js';
import { creaJobs } from './jobs.js';
import { CRON_PULIZIA_AUTH, jobPuliziaAuth, NOME_PULIZIA_AUTH } from './pulizia-auth.js';
import { avviaWorker } from './worker.js';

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

describe('job pulizia-auth', () => {
  it('è registrato dal worker con la soglia della configurazione', () => {
    const [job] = creaJobs({ ...leggiConfigWorker({}), puliziaAuthGiorni: 45 });
    expect(job?.nome).toBe(NOME_PULIZIA_AUTH);
    expect(job?.ricorrenza).toEqual({ cron: CRON_PULIZIA_AUTH, dati: {} });
  });

  it('pianifica la ricorrenza ed elimina solo le righe scadute oltre la soglia', async () => {
    const utenteId = randomUUID();
    await admin`insert into utente (id, email) values (${utenteId}, ${`${utenteId}@esempio.test`})`;
    const scadenze = { valida: '1 day', recente: '-5 days', vecchia: '-40 days' };
    for (const [etichetta, delta] of Object.entries(scadenze)) {
      await admin`insert into sessione (utente_id, token, scade_il)
        values (${utenteId}, ${`${utenteId}-${etichetta}`}, now() + ${delta}::interval)`;
      await admin`insert into verifica_auth (identificatore, valore, scade_il)
        values (${utenteId}, ${etichetta}, now() + ${delta}::interval)`;
    }

    const messaggi: { messaggio: string; dati?: Record<string, unknown> }[] = [];
    // ESEMPIO – 30 giorni come in docs/10.
    const job = jobPuliziaAuth(30);
    const worker = await avviaWorker({
      url,
      db: conn.db,
      jobs: [job],
      pollingSecondi: 0.5,
      log: (_, messaggio, dati) => messaggi.push({ messaggio, ...(dati ? { dati } : {}) }),
    });
    try {
      const [pianificato] = await admin<{ cron: string; timezone: string }[]>`
        select cron, timezone from pgboss.schedule where name = ${NOME_PULIZIA_AUTH}`;
      expect(pianificato).toEqual({ cron: CRON_PULIZIA_AUTH, timezone: 'Europe/Rome' });

      await worker.accoda(job, {});
      const fine = Date.now() + 20_000;
      while (!messaggi.some((m) => m.messaggio === 'pulizia di sessioni e token scaduti')) {
        if (Date.now() > fine) throw new Error('job non eseguito in tempo');
        await new Promise((r) => setTimeout(r, 100));
      }
    } finally {
      await worker.ferma();
    }

    const sessioni = await admin<{ token: string }[]>`
      select token from sessione where utente_id = ${utenteId} order by token`;
    const verifiche = await admin<{ valore: string }[]>`
      select valore from verifica_auth where identificatore = ${utenteId} order by valore`;
    expect(sessioni.map((r) => r.token)).toEqual([`${utenteId}-recente`, `${utenteId}-valida`]);
    expect(verifiche.map((r) => r.valore)).toEqual(['recente', 'valida']);

    const log = messaggi.find((m) => m.messaggio === 'pulizia di sessioni e token scaduti');
    expect(log?.dati).toMatchObject({ giorni: 30 });
    expect(log?.dati?.sessioni).toBeGreaterThanOrEqual(1);
    // Il log riporta solo conteggi: nessun token, email o id utente.
    expect(JSON.stringify(log)).not.toContain(utenteId);
  });

  it('rifiuta dati inattesi all’accodamento', async () => {
    const job = jobPuliziaAuth(30);
    const worker = await avviaWorker({ url, db: conn.db, jobs: [job], log: () => undefined });
    try {
      await expect(worker.accoda(job, { extra: 1 } as never)).rejects.toThrow();
    } finally {
      await worker.ferma();
    }
  });
});
