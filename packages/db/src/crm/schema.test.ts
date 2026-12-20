/**
 * F-340: le tabelle dichiarate in `schema.ts` (solo per i tipi) coincidono con quelle create
 * dalle migrazioni scritte a mano: stessi nomi, stesse colonne, stesso «obbligatorio».
 * Nessuna colonna dello schema `crm` si chiama `tenant_id`.
 */
import { getTableColumns } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from '../amministrazione.js';
import { TABELLE_CRM } from './schema.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
});

afterAll(async () => {
  await admin.end({ timeout: 5 });
});

describe('schema crm: dichiarato e reale', () => {
  it('stesse tabelle e stesse colonne', async () => {
    const reali = await admin<{ tabella: string; colonna: string; obbligatoria: boolean }[]>`
      select table_name as tabella, column_name as colonna, is_nullable = 'NO' as obbligatoria
      from information_schema.columns where table_schema = 'crm'
      order by table_name, ordinal_position`;
    const nelDb: Record<string, string[]> = {};
    for (const r of reali) {
      (nelDb[r.tabella] ??= []).push(`${r.colonna}${r.obbligatoria ? '!' : ''}`);
    }
    const dichiarate: Record<string, string[]> = {};
    for (const [nome, tabella] of Object.entries(TABELLE_CRM).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      dichiarate[nome] = Object.values(getTableColumns(tabella)).map(
        (c) => `${c.name}${c.notNull ? '!' : ''}`,
      );
    }
    expect(dichiarate).toEqual(nelDb);
  });

  it('nessuna colonna si chiama tenant_id e tutte le tabelle sono di app_owner', async () => {
    const colonne = await admin`
      select table_name from information_schema.columns
      where table_schema = 'crm' and column_name = 'tenant_id'`;
    expect(colonne).toEqual([]);
    const proprietari = await admin<{ tableowner: string }[]>`
      select distinct tableowner from pg_tables where schemaname = 'crm'`;
    expect(proprietari.map((p) => p.tableowner)).toEqual(['app_owner']);
  });
});
