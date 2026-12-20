/**
 * F-340: il passo che, dopo le migrazioni, assegna le funzioni di `crm_lettura` e `crm_azioni`
 * ai ruoli senza accesso e le rende eseguibili solo da `crm_app` (docs/12-crm.md §3.1).
 * Lavora su un database a parte, creato e tolto qui, così le prove sul catalogo del database
 * dei test non vedono le funzioni di comodo.
 */
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  assegnaFunzioniCrm,
  leggiDestinazione,
  ricreaDatabase,
  RUOLI_CRM,
  urlAdminPer,
} from '../amministrazione.js';

const { url, urlAdmin } = inject('dbTest');
const NOME_DB = `${leggiDestinazione(url).nomeDb}_crm_passo`;

let sql: postgres.Sql;

beforeAll(async () => {
  await ricreaDatabase(urlAdmin, NOME_DB);
  sql = postgres(urlAdminPer(urlAdmin, NOME_DB), { max: 1, onnotice: () => undefined });
  await sql.unsafe(`
    SET ROLE app_owner;
    CREATE SCHEMA crm_lettura; CREATE SCHEMA crm_azioni; CREATE SCHEMA altro;
    CREATE FUNCTION crm_lettura.uno() RETURNS int LANGUAGE sql SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp AS $$ SELECT 1 $$;
    CREATE FUNCTION crm_lettura.con_argomenti(p_a uuid, p_b date DEFAULT NULL) RETURNS int
      LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$ SELECT 2 $$;
    CREATE FUNCTION crm_azioni.due() RETURNS int LANGUAGE sql SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp AS $$ SELECT 3 $$;
    CREATE FUNCTION altro.fuori() RETURNS int LANGUAGE sql AS $$ SELECT 4 $$;
    RESET ROLE;
  `);
});

afterAll(async () => {
  await sql.end({ timeout: 5 });
  const admin = postgres(urlAdminPer(urlAdmin, 'postgres'), { max: 1, onnotice: () => undefined });
  try {
    await admin.unsafe(`DROP DATABASE IF EXISTS ${NOME_DB} WITH (FORCE)`);
  } finally {
    await admin.end({ timeout: 5 });
  }
});

const stato = () => sql<{ funzione: string; proprietario: string; permessi: string | null }[]>`
  select n.nspname || '.' || p.proname as funzione, pg_get_userbyid(p.proowner) as proprietario,
         p.proacl::text as permessi
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('crm_lettura', 'crm_azioni', 'altro') order by 1`;

describe('assegnaFunzioniCrm', () => {
  it('prima del passo le funzioni sono di app_owner', async () => {
    expect((await stato()).map((f) => f.proprietario)).toEqual([
      'app_owner',
      'app_owner',
      'app_owner',
      'app_owner',
    ]);
  });

  it('assegna proprietario ed EXECUTE, ed è ripetibile', async () => {
    await assegnaFunzioniCrm(urlAdmin, NOME_DB);
    const prima = await stato();
    await assegnaFunzioniCrm(urlAdmin, NOME_DB);
    await assegnaFunzioniCrm(urlAdmin, NOME_DB);
    expect(await stato()).toEqual(prima);
    expect(prima).toEqual([
      { funzione: 'altro.fuori', proprietario: 'app_owner', permessi: null },
      {
        funzione: 'crm_azioni.due',
        proprietario: RUOLI_CRM.scrittore,
        permessi: '{crm_scrittore=X/crm_scrittore,crm_app=X/crm_scrittore}',
      },
      {
        funzione: 'crm_lettura.con_argomenti',
        proprietario: RUOLI_CRM.lettore,
        permessi: '{crm_lettore=X/crm_lettore,crm_app=X/crm_lettore}',
      },
      {
        funzione: 'crm_lettura.uno',
        proprietario: RUOLI_CRM.lettore,
        permessi: '{crm_lettore=X/crm_lettore,crm_app=X/crm_lettore}',
      },
    ]);
  });

  it('una funzione aggiunta dopo viene presa alla passata successiva', async () => {
    await sql.unsafe(`
      SET ROLE app_owner;
      CREATE FUNCTION crm_lettura.tre() RETURNS int LANGUAGE sql AS $$ SELECT 5 $$;
      RESET ROLE;`);
    await assegnaFunzioniCrm(urlAdmin, NOME_DB);
    const tre = (await stato()).find((f) => f.funzione === 'crm_lettura.tre');
    expect(tre).toMatchObject({ proprietario: RUOLI_CRM.lettore });
    expect(tre?.permessi).not.toContain('=X/crm_lettore,=X');
    expect(tre?.permessi?.startsWith('{=X')).toBe(false);
  });

  it('dopo il passo app_owner non può più sostituirla, ma può eliminarla e ricrearla', async () => {
    await sql.unsafe('SET ROLE app_owner');
    try {
      await expect(
        sql.unsafe(`CREATE OR REPLACE FUNCTION crm_lettura.uno() RETURNS int LANGUAGE sql
                    AS $$ SELECT 10 $$`),
      ).rejects.toThrow(/must be owner of function uno/);
      await sql.unsafe(`DROP FUNCTION crm_lettura.uno()`);
      await sql.unsafe(`CREATE FUNCTION crm_lettura.uno() RETURNS int LANGUAGE sql SECURITY DEFINER
                        SET search_path = pg_catalog, pg_temp AS $$ SELECT 10 $$`);
    } finally {
      await sql.unsafe('RESET ROLE');
    }
    await assegnaFunzioniCrm(urlAdmin, NOME_DB);
    expect((await stato()).find((f) => f.funzione === 'crm_lettura.uno')).toMatchObject({
      proprietario: RUOLI_CRM.lettore,
      permessi: '{crm_lettore=X/crm_lettore,crm_app=X/crm_lettore}',
    });
  });
});
