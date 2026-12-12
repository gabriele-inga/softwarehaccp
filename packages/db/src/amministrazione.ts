/**
 * Operazioni con il superutente del cluster: ruoli, (ri)creazione del database, migrazioni.
 * Usate solo dagli script `db:reset` / `db:migrate` e dal setup dei test, mai dall'applicazione.
 */
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { PgBoss } from 'pg-boss';
import postgres from 'postgres';
import { SCHEMA_CODA } from './coda.js';

export const RUOLO_OWNER = 'app_owner';
export const RUOLO_APP = 'app_user';

const CARTELLA_MIGRAZIONI = fileURLToPath(new URL('../migrations', import.meta.url));
const NOME_DB_VALIDO = /^[a-z_][a-z0-9_]{0,62}$/;
const DB_DI_SISTEMA = new Set(['postgres', 'template0', 'template1']);

interface DestinazioneDb {
  nomeDb: string;
  utente: string;
  password: string;
}

/** Estrae nome del DB e credenziali di `app_user` dall'URL applicativo. */
export function leggiDestinazione(urlApp: string): DestinazioneDb {
  const u = new URL(urlApp);
  const nomeDb = decodeURIComponent(u.pathname.replace(/^\//, ''));
  const utente = decodeURIComponent(u.username);
  if (!NOME_DB_VALIDO.test(nomeDb) || DB_DI_SISTEMA.has(nomeDb)) {
    throw new Error(`Nome database non valido o di sistema: "${nomeDb}"`);
  }
  if (utente !== RUOLO_APP) {
    throw new Error(`L'URL applicativo deve usare il ruolo ${RUOLO_APP} (trovato "${utente}")`);
  }
  return { nomeDb, utente, password: decodeURIComponent(u.password) };
}

/** URL admin puntato a un database specifico. */
export function urlAdminPer(urlAdmin: string, nomeDb: string): string {
  const u = new URL(urlAdmin);
  u.pathname = `/${nomeDb}`;
  return u.toString();
}

async function conAdmin<T>(url: string, fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Chiave del lock consultivo che serializza `assicuraRuoli` (arbitraria, fissa). */
const LOCK_RUOLI = 4_204_001;

/**
 * Crea (o riallinea) i ruoli del cluster: `app_owner` senza login, proprietario di tabelle e
 * migrazioni; `app_user` con login, **senza** SUPERUSER né BYPASSRLS.
 *
 * I ruoli sono del cluster, ma più processi (i setup dei test di db, api e worker, avviati
 * insieme) possono chiamarla nello stesso momento: due ALTER ROLE concorrenti falliscono con
 * "tuple concurrently updated" e due CREATE ROLE con "already exists". Per questo lavora in una
 * transazione sul DB `postgres` (i lock consultivi valgono per database) dopo aver preso un lock
 * consultivo: chi arriva dopo aspetta e rilegge i ruoli già creati.
 */
export async function assicuraRuoli(urlAdmin: string, passwordApp: string): Promise<void> {
  await conAdmin(urlAdminPer(urlAdmin, 'postgres'), (conn) =>
    conn.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(${LOCK_RUOLI})`;
      await riallineaRuoli(sql, passwordApp);
    }),
  );
}

async function riallineaRuoli(sql: postgres.TransactionSql, passwordApp: string): Promise<void> {
  const [io] = await sql<{ super: boolean }[]>`
    select rolsuper as super from pg_roles where rolname = current_user`;
  if (!io?.super) throw new Error('DATABASE_ADMIN_URL deve usare un superutente del cluster');

  const attributi = 'NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION';
  const esiste = async (ruolo: string) =>
    (await sql`select 1 from pg_roles where rolname = ${ruolo}`).length > 0;

  const owner = (await esiste(RUOLO_OWNER)) ? 'ALTER' : 'CREATE';
  await sql.unsafe(`${owner} ROLE ${RUOLO_OWNER} WITH NOLOGIN ${attributi}`);

  // Il DDL non accetta parametri: la password viene quotata dal server con format(%L).
  const verbo = (await esiste(RUOLO_APP)) ? 'ALTER' : 'CREATE';
  const [cmd] = await sql<{ q: string }[]>`
    select format(${`${verbo} ROLE ${RUOLO_APP} WITH LOGIN ${attributi} PASSWORD %L`}, ${passwordApp}::text) as q`;
  if (!cmd) throw new Error('Impossibile preparare il comando per il ruolo applicativo');
  await sql.unsafe(cmd.q);
}

/** Elimina e ricrea il database, di proprietà di `app_owner`, accessibile solo ad `app_user`. */
export function ricreaDatabase(urlAdmin: string, nomeDb: string): Promise<void> {
  return creaDatabase(urlAdmin, nomeDb, true);
}

/** Crea il database solo se non esiste (dati conservati tra un avvio e l'altro, es. demo). */
export function assicuraDatabase(urlAdmin: string, nomeDb: string): Promise<void> {
  return creaDatabase(urlAdmin, nomeDb, false);
}

async function creaDatabase(urlAdmin: string, nomeDb: string, ricrea: boolean): Promise<void> {
  if (!NOME_DB_VALIDO.test(nomeDb) || DB_DI_SISTEMA.has(nomeDb)) {
    throw new Error(`Nome database non valido o di sistema: "${nomeDb}"`);
  }
  const creato = await conAdmin(urlAdminPer(urlAdmin, 'postgres'), async (sql) => {
    if (ricrea) {
      await sql.unsafe(`DROP DATABASE IF EXISTS ${nomeDb} WITH (FORCE)`);
    } else if ((await sql`select 1 from pg_database where datname = ${nomeDb}`).length > 0) {
      return false;
    }
    await sql.unsafe(`CREATE DATABASE ${nomeDb} OWNER ${RUOLO_OWNER}`);
    await sql.unsafe(`REVOKE ALL ON DATABASE ${nomeDb} FROM PUBLIC`);
    await sql.unsafe(`GRANT CONNECT, TEMPORARY ON DATABASE ${nomeDb} TO ${RUOLO_APP}`);
    return true;
  });
  if (!creato) return;
  await conAdmin(urlAdminPer(urlAdmin, nomeDb), async (sql) => {
    await sql.unsafe(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`);
  });
}

/**
 * Applica le migrazioni pendenti come `app_owner` (le tabelle risultano sue, non del superutente),
 * poi installa o aggiorna lo schema della coda dei job.
 */
export async function applicaMigrazioni(urlAdmin: string, nomeDb: string): Promise<void> {
  await conAdmin(urlAdminPer(urlAdmin, nomeDb), async (sql) => {
    await sql.unsafe(`SET ROLE ${RUOLO_OWNER}`);
    await migrate(drizzle(sql), { migrationsFolder: CARTELLA_MIGRAZIONI });
  });
  await installaCodaJob(urlAdmin, nomeDb);
}

/**
 * Installa (o migra alla versione della libreria) lo schema `pgboss` come `app_owner`, poi concede
 * ad `app_user` solo il DML: a runtime api e worker non possono né creare né modificare lo schema
 * (per questo le code non usano mai `partition: true`, che creerebbe tabelle).
 */
export async function installaCodaJob(urlAdmin: string, nomeDb: string): Promise<void> {
  const boss = new PgBoss({
    connectionString: urlAdminPer(urlAdmin, nomeDb),
    schema: SCHEMA_CODA,
    options: `-c role=${RUOLO_OWNER}`,
    max: 1,
    migrate: true,
    createSchema: true,
    supervise: false,
    schedule: false,
  });
  await boss.start();
  await boss.stop({ graceful: false });

  await conAdmin(urlAdminPer(urlAdmin, nomeDb), async (sql) => {
    await sql.unsafe(`SET ROLE ${RUOLO_OWNER}`);
    await sql.unsafe(`
      REVOKE ALL ON SCHEMA ${SCHEMA_CODA} FROM PUBLIC;
      GRANT USAGE ON SCHEMA ${SCHEMA_CODA} TO ${RUOLO_APP};
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${SCHEMA_CODA} TO ${RUOLO_APP};
      GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA ${SCHEMA_CODA} TO ${RUOLO_APP};
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA ${SCHEMA_CODA} TO ${RUOLO_APP};
    `);
  });
}
