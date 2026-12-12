/**
 * Ruoli del cluster: più setup dei test (db, api, worker) chiamano `assicuraRuoli` nello stesso
 * momento sullo stesso PostgreSQL. Senza serializzazione l'ALTER ROLE concorrente fallisce con
 * "tuple concurrently updated".
 */
import postgres from 'postgres';
import { describe, expect, inject, it } from 'vitest';
import { assicuraRuoli, leggiDestinazione, RUOLO_APP } from './amministrazione.js';

const { url, urlAdmin } = inject('dbTest');

describe('assicuraRuoli', () => {
  it('regge chiamate in parallelo e lascia app_user senza privilegi', async () => {
    const { password } = leggiDestinazione(url);
    const esiti = await Promise.allSettled(
      Array.from({ length: 12 }, () => assicuraRuoli(urlAdmin, password)),
    );
    expect(esiti.filter((e) => e.status === 'rejected')).toEqual([]);

    const sql = postgres(url, { max: 1, onnotice: () => undefined });
    try {
      const [ruolo] = await sql<{ super: boolean; bypass: boolean; login: boolean }[]>`
        select rolsuper as super, rolbypassrls as bypass, rolcanlogin as login
        from pg_roles where rolname = ${RUOLO_APP}`;
      expect(ruolo).toEqual({ super: false, bypass: false, login: true });
    } finally {
      await sql.end({ timeout: 5 });
    }
  });
});
