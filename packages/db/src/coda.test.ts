/** F-271: la coda dei job dell'api sopporta un database che cade e torna. */
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { creaProduttoreCoda, SCHEMA_CODA } from './coda.js';

const { url, urlAdmin } = inject('dbTest');
const CODA = 'prova-coda-caduta';

describe('creaProduttoreCoda', () => {
  // L'amministratore sul database dei test: serve per chiudere le connessioni altrui.
  const sql = postgres(Object.assign(new URL(urlAdmin), { pathname: new URL(url).pathname }).href, {
    max: 1,
    onnotice: () => undefined,
  });
  const job = async () => {
    const [r] = await sql<{ n: number }[]>`
      select count(*)::int as n from ${sql(SCHEMA_CODA)}.job where name = ${CODA}`;
    return r?.n;
  };

  beforeAll(async () => {
    await sql`select 1`;
  });
  afterAll(async () => {
    await sql`delete from ${sql(SCHEMA_CODA)}.job where name = ${CODA}`;
    await sql.end({ timeout: 5 });
  });

  it('una connessione caduta si segnala senza spegnere il processo, e l’invio riprende', async () => {
    const suErrore = vi.fn();
    const coda = await creaProduttoreCoda(url, suErrore);
    try {
      expect(await coda.accoda(CODA, { n: 1 })).toEqual(expect.any(String));
      const chiuse = await sql<{ ok: boolean }[]>`
        select pg_terminate_backend(pid) as ok from pg_stat_activity
        where application_name = 'haccp-api' and datname = current_database()`;
      expect(chiuse.length).toBeGreaterThan(0);
      await vi.waitFor(() => {
        expect(suErrore).toHaveBeenCalled();
      });
      expect(await coda.accoda(CODA, { n: 2 })).toEqual(expect.any(String));
      expect(await job()).toBe(2);
    } finally {
      await coda.ferma();
    }
  });

  it('una coda non creata per un errore si ricrea alla richiesta dopo', async () => {
    const coda = await creaProduttoreCoda(url);
    const nome = `${CODA}-2`;
    try {
      // Tabella delle code bloccata in scrittura per app_user: la creazione fallisce.
      await sql`revoke insert on ${sql(SCHEMA_CODA)}.queue from app_user`;
      await expect(coda.accoda(nome, {})).rejects.toThrow();
      await sql`grant insert on ${sql(SCHEMA_CODA)}.queue to app_user`;
      expect(await coda.accoda(nome, {})).toEqual(expect.any(String));
    } finally {
      await sql`grant insert on ${sql(SCHEMA_CODA)}.queue to app_user`;
      await sql`delete from ${sql(SCHEMA_CODA)}.job where name = ${nome}`;
      await coda.ferma();
    }
  });
});
