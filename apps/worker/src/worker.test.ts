/** Integrazione su PostgreSQL reale: coda pg-boss, ripetizioni, dead-letter e job per tenant (F-008). */
import { randomUUID } from 'node:crypto';
import { audit, creaDb, verificaCatenaAudit, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import { contestoSistema, definisciJob, jobPerTenant, nomeDeadLetter } from './coda.js';
import type { Livello } from './log.js';
import { avviaWorker, type OpzioniWorker, type Worker } from './worker.js';
import type { ContestoErrore } from '@haccp/shared';

const { url, urlAdmin } = inject('dbTest');

interface Riga {
  livello: Livello;
  messaggio: string;
  dati?: Record<string, unknown>;
}

let conn: ConnessioneDb;
let admin: postgres.Sql;
const avviati: Worker[] = [];
let righe: Riga[] = [];

const A = randomUUID();
const B = randomUUID();

function nomeCoda(prefisso: string): string {
  return `test-${prefisso}-${randomUUID().slice(0, 8)}`;
}

async function avvia(opzioni: Omit<OpzioniWorker, 'url' | 'db'>): Promise<Worker> {
  const w = await avviaWorker({
    url,
    db: conn.db,
    pollingSecondi: 0.5,
    log: (livello, messaggio, dati) =>
      righe.push({ livello, messaggio, ...(dati ? { dati } : {}) }),
    ...opzioni,
  });
  avviati.push(w);
  return w;
}

async function fermaTutti(): Promise<void> {
  await Promise.all(avviati.splice(0).map((w) => w.ferma()));
}

async function attendi(condizione: () => boolean | Promise<boolean>, ms = 20_000): Promise<void> {
  const fine = Date.now() + ms;
  while (!(await condizione())) {
    if (Date.now() > fine) throw new Error('condizione non raggiunta in tempo');
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function statoJob(coda: string, id: string | null): Promise<string | undefined> {
  const [r] = await admin<{ state: string }[]>`
    select state::text from pgboss.job where name = ${coda} and id = ${id ?? ''}`;
  return r?.state;
}

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'Tenant A'), (${B}, 'Tenant B')`;
});

afterEach(async () => {
  await fermaTutti();
  righe = [];
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('coda dei job', () => {
  it('un job accodato viene eseguito una sola volta anche con due worker in parallelo', async () => {
    const esecuzioni = new Map<number, number>();
    const job = definisciJob({
      nome: nomeCoda('unico'),
      dati: z.object({ n: z.number().int() }),
      esegui: async ({ n }) => {
        esecuzioni.set(n, (esecuzioni.get(n) ?? 0) + 1);
        await new Promise((r) => setTimeout(r, 20));
      },
    });
    const w1 = await avvia({ jobs: [job] });
    await avvia({ jobs: [job] });

    const ids = await Promise.all(Array.from({ length: 20 }, (_, n) => w1.accoda(job, { n })));
    await attendi(() => esecuzioni.size === 20);
    // Margine per far emergere un'eventuale doppia esecuzione.
    await new Promise((r) => setTimeout(r, 1500));

    expect([...esecuzioni.values()].every((v) => v === 1)).toBe(true);
    for (const id of ids) expect(await statoJob(job.nome, id)).toBe('completed');
  });

  it('rifiuta dati non validi già all’accodamento', async () => {
    const job = definisciJob({
      nome: nomeCoda('validazione'),
      dati: z.object({ n: z.number().int() }),
      esegui: () => Promise.resolve(),
    });
    const w = await avvia({ jobs: [job] });
    await expect(w.accoda(job, { n: 1.5 })).rejects.toThrow();
    const [r] = await admin<{ n: number }[]>`
      select count(*)::int as n from pgboss.job where name = ${job.nome}`;
    expect(r?.n).toBe(0);
  });

  it('un job ritardato non parte prima del tempo indicato', async () => {
    let eseguito = false;
    const job = definisciJob({
      nome: nomeCoda('ritardo'),
      dati: z.object({}),
      esegui: () => {
        eseguito = true;
        return Promise.resolve();
      },
    });
    const w = await avvia({ jobs: [job] });
    const id = await w.accoda(job, {}, { traSecondi: 60 });
    await new Promise((r) => setTimeout(r, 1500));
    expect(eseguito).toBe(false);
    expect(await statoJob(job.nome, id)).toBe('created');
  });

  it('ripete un job fallito con backoff esponenziale finché riesce', async () => {
    const tentativi: number[] = [];
    const job = definisciJob({
      nome: nomeCoda('ripeti'),
      dati: z.object({}),
      ripetizioni: { volte: 3, ritardoSecondi: 1, ritardoMaxSecondi: 2 },
      esegui: (_, { ripetizione }) => {
        tentativi.push(ripetizione);
        return tentativi.length < 3 ? Promise.reject(new Error('guasto')) : Promise.resolve();
      },
    });
    const w = await avvia({ jobs: [job] });

    const [coda] = await admin<
      { retry_limit: number; retry_delay: number; retry_backoff: boolean; dead_letter: string }[]
    >`select retry_limit, retry_delay, retry_backoff, dead_letter
      from pgboss.queue where name = ${job.nome}`;
    expect(coda).toEqual({
      retry_limit: 3,
      retry_delay: 1,
      retry_backoff: true,
      dead_letter: nomeDeadLetter(job.nome),
    });

    const id = await w.accoda(job, {});
    await attendi(() => tentativi.length === 3);
    await attendi(async () => (await statoJob(job.nome, id)) === 'completed');
    expect(tentativi).toEqual([0, 1, 2]);
    const avvisi = righe.filter((r) => r.messaggio === 'job fallito');
    expect(avvisi.map((r) => r.dati?.ripetizione)).toEqual([0, 1]);
    expect(avvisi[0]?.dati).toMatchObject({ coda: job.nome, id, errore: 'Error: guasto' });
    expect(righe.some((r) => r.livello === 'errore')).toBe(false);
  });

  it('esaurite le ripetizioni il job finisce nella dead-letter, che viene loggata', async () => {
    let tentativi = 0;
    const job = definisciJob({
      nome: nomeCoda('dead'),
      dati: z.object({ registroId: z.uuid(), token: z.string() }),
      ripetizioni: { volte: 1, ritardoSecondi: 1 },
      esegui: () => {
        tentativi += 1;
        return Promise.reject(new Error('sempre guasto'));
      },
    });
    // F-015: all'ultima ripetizione fallita l'errore va al tracciamento (solo identificativi).
    const segnalati: { errore: unknown; contesto: ContestoErrore }[] = [];
    const w = await avvia({
      jobs: [job],
      tracciatoErrori: {
        cattura: (errore, contesto) => {
          segnalati.push({ errore, contesto });
          return Promise.resolve();
        },
      },
    });
    const registroId = randomUUID();
    const id = await w.accoda(job, { registroId, token: 'segreto-del-link-123' });

    await attendi(() => righe.some((r) => r.livello === 'errore'));
    const errore = righe.find((r) => r.livello === 'errore');
    expect(errore?.messaggio).toBe('job fallito definitivamente: ripetizioni esaurite');
    expect(errore?.dati).toMatchObject({
      coda: job.nome,
      dati: { registroId, token: '[omesso]' },
    });
    expect(JSON.stringify(righe)).not.toContain('segreto-del-link-123');
    expect(tentativi).toBe(2);
    expect(await statoJob(job.nome, id)).toBe('failed');
    expect(segnalati.map((x) => x.contesto)).toEqual([
      { componente: 'worker', extra: { coda: job.nome, job: id, ripetizione: 1 } },
    ]);
  });

  it('i job per tenant girano dentro withTenant e vedono solo il proprio tenant', async () => {
    const visti: string[][] = [];
    const job = jobPerTenant({
      nome: nomeCoda('tenant'),
      dati: z.object({ motivo: z.string() }),
      esegui: async (tx, dati) => {
        const righeTenant = await tx.query.tenant.findMany({ columns: { id: true } });
        // F-085: anche i dati delle sedi (con le loro policy) restano quelli del tenant del job.
        const righeSede = await tx.query.sede.findMany({ columns: { id: true } });
        visti.push([
          dati.tenantId,
          dati.motivo,
          ...righeTenant.map((t) => t.id),
          ...righeSede.map((s) => s.id),
        ]);
      },
    });
    const sedeA = randomUUID();
    const sedeB = randomUUID();
    await admin`insert into sede (id, tenant_id, nome) values (${sedeA}, ${A}, 'Sede A'), (${sedeB}, ${B}, 'Sede B')`;
    const w = await avvia({ jobs: [job] });
    await w.accoda(job, { tenantId: A, motivo: 'prova' });
    await w.accoda(job, { tenantId: B, motivo: 'prova' });
    await attendi(() => visti.length === 2);
    expect(visti).toEqual(
      expect.arrayContaining([
        [A, 'prova', A, sedeA],
        [B, 'prova', B, sedeB],
      ]),
    );

    await expect(w.accoda(job, { tenantId: 'non-un-uuid', motivo: 'x' })).rejects.toThrow();
  });

  it("un job per tenant scrive nell'audit come sistema, nella catena del tenant", async () => {
    let fatto = false;
    const job = jobPerTenant({
      nome: nomeCoda('audit'),
      dati: z.object({ azione: z.literal('pulizia') }),
      esegui: async (tx, dati) => {
        await audit(tx, contestoSistema(dati.tenantId), {
          azione: dati.azione,
          entitaTipo: 'prova',
          dopo: { eseguito: true },
        });
        fatto = true;
      },
    });
    const w = await avvia({ jobs: [job] });
    await w.accoda(job, { tenantId: A, azione: 'pulizia' });
    // `fatto` diventa vero dentro la transazione: si aspetta anche il commit della riga.
    const leggi = () =>
      admin<{ utente_id: string | null; attore: string; azione: string }[]>`
        select utente_id, attore, azione from audit_log where tenant_id = ${A}`;
    await attendi(async () => fatto && (await leggi()).length > 0);

    const righeAudit = await leggi();
    expect(righeAudit).toEqual([{ utente_id: null, attore: 'sistema', azione: 'pulizia' }]);
    expect(await verificaCatenaAudit(conn.db, contestoSistema(A))).toEqual({
      valida: true,
      righe: 1,
    });
  });

  it('registra la ricorrenza con cron nel fuso Europe/Rome e la rimuove se tolta', async () => {
    const nome = nomeCoda('cron');
    const base = { nome, dati: z.object({}), esegui: () => Promise.resolve() };
    await avvia({ jobs: [definisciJob({ ...base, ricorrenza: { cron: '0 6 * * *', dati: {} } })] });
    const leggi = () =>
      admin<{ cron: string; timezone: string }[]>`
        select cron, timezone from pgboss.schedule where name = ${nome}`;
    expect(await leggi()).toEqual([{ cron: '0 6 * * *', timezone: 'Europe/Rome' }]);

    await fermaTutti();
    await avvia({ jobs: [definisciJob(base)] });
    expect(await leggi()).toEqual([]);
  });

  it('app_user usa la coda ma non può modificarne lo schema', async () => {
    const app = postgres(url, { max: 1, onnotice: () => undefined });
    try {
      await expect(app`select count(*) from pgboss.job`).resolves.toBeDefined();
      await expect(app.unsafe('create table pgboss.intrusa (id int)')).rejects.toThrow(
        /permission denied/,
      );
      await expect(app.unsafe('alter table pgboss.job add column x int')).rejects.toThrow(
        /must be owner/,
      );
    } finally {
      await app.end({ timeout: 5 });
    }
  });
});
