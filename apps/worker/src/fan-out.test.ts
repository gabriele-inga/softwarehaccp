/** Job ricorrenti estesi a tutti i tenant (F-126), su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import { idDeterministico, jobPerTenant, jobSuTuttiITenant } from './coda.js';
import { avviaWorker } from './worker.js';

const { url, urlAdmin } = inject('dbTest');

let conn: ConnessioneDb;
let admin: postgres.Sql;
const ATTIVO = randomUUID();
const SOSPESO = randomUUID();
const DISDETTO = randomUUID();
const MIEI = new Set<string>([ATTIVO, SOSPESO, DISDETTO]);

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  await admin`insert into tenant (id, ragione_sociale, stato) values
    (${ATTIVO}, 'Attivo', 'attivo'), (${SOSPESO}, 'Sospeso', 'sospeso'),
    (${DISDETTO}, 'Disdetto', 'disdetto')`;
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

// Margine ampio: il fan-out accoda un job per ogni tenant del DB di test, che sotto carico
// (tutti i pacchetti in parallelo in CI) può contenere centinaia di aziende.
async function attendi(condizione: () => boolean, ms = 90_000): Promise<void> {
  const fine = Date.now() + ms;
  while (!condizione()) {
    if (Date.now() > fine) throw new Error('condizione non raggiunta in tempo');
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('idDeterministico', () => {
  it('è un uuid stabile per la stessa chiave e diverso per chiavi diverse', () => {
    const a = idDeterministico('coda|t|1');
    expect(a).toBe(idDeterministico('coda|t|1'));
    expect(a).not.toBe(idDeterministico('coda|t|2'));
    expect(z.uuid().safeParse(a).success).toBe(true);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('jobSuTuttiITenant', () => {
  it('accoda un job per tenant, esclude i disdetti e non duplica nella stessa finestra', async () => {
    const eseguiti: string[] = [];
    const figlio = jobPerTenant({
      nome: `test-figlio-${randomUUID().slice(0, 8)}`,
      dati: z.object({ tipo: z.string() }),
      esegui: async (tx, dati) => {
        // Dentro withTenant: il job vede solo il proprio tenant.
        const visibili = await tx.query.tenant.findMany({ columns: { id: true } });
        expect(visibili.map((t) => t.id)).toEqual([dati.tenantId]);
        expect(dati.tipo).toBe('giornaliero');
        if (MIEI.has(dati.tenantId)) eseguiti.push(dati.tenantId);
      },
    });
    let adesso = new Date('2026-09-29T10:00:00Z');
    const fanOut = jobSuTuttiITenant({
      nome: `test-fanout-${randomUUID().slice(0, 8)}`,
      cron: '0 6 * * *',
      job: figlio,
      dati: { tipo: 'giornaliero' },
      finestraSecondi: 86_400,
      adesso: () => adesso,
    });
    const log: Record<string, unknown>[] = [];
    const worker = await avviaWorker({
      url,
      db: conn.db,
      jobs: [fanOut, figlio],
      pollingSecondi: 0.5,
      log: (_, messaggio, dati) => {
        if (messaggio === 'job accodato per ogni tenant' && dati) log.push(dati);
      },
    });
    try {
      const [pianificato] = await admin<{ cron: string }[]>`
        select cron from pgboss.schedule where name = ${fanOut.nome}`;
      expect(pianificato?.cron).toBe('0 6 * * *');

      // Due esecuzioni nella stessa finestra (es. cron doppio o ripetizione).
      await worker.accoda(fanOut, {});
      await attendi(() => log.length === 1);
      await worker.accoda(fanOut, {});
      await attendi(() => log.length === 2);
      await attendi(() => eseguiti.length === 2);
      await new Promise((r) => setTimeout(r, 1500));
      expect([...eseguiti].sort()).toEqual([ATTIVO, SOSPESO].sort());
      expect(log[1]).toMatchObject({ accodati: 0, coda: figlio.nome });

      // Finestra successiva: un nuovo job per tenant.
      adesso = new Date('2026-09-30T10:00:00Z');
      await worker.accoda(fanOut, {});
      await attendi(() => eseguiti.length === 4);
      await new Promise((r) => setTimeout(r, 1000));
      expect(eseguiti.filter((t) => t === ATTIVO)).toHaveLength(2);
      expect(eseguiti).not.toContain(DISDETTO);
    } finally {
      await worker.ferma();
    }
  }, 240_000);

  it('rifiuta finestre inferiori a un minuto', () => {
    const figlio = jobPerTenant({
      nome: 'x',
      dati: z.object({}),
      esegui: () => Promise.resolve(),
    });
    expect(() =>
      jobSuTuttiITenant({
        nome: 'y',
        cron: '* * * * *',
        job: figlio,
        dati: {},
        finestraSecondi: 10,
      }),
    ).toThrow();
  });
});
