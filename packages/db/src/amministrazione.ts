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

  // ── corsia B ──
  // F-340: ruoli del CRM interno (docs/12-crm.md §3.1). Nascono SENZA accesso e senza
  // credenziali: quelle di `crm_app` e `crm_ops` le imposta l'installazione (o la demo), mai
  // questo passo, che gira anche dal servizio delle migrazioni. Su un ruolo già esistente si
  // riallineano i divieti e i limiti, senza toccare LOGIN né la credenziale.
  // F-342: le funzioni di lettura del CRM dichiarano `SET app.sedi = '*'` come attributo. Per un
  // parametro personalizzato PostgreSQL lo permette solo a chi ha questo permesso (del cluster):
  // va ad `app_owner`, che crea le funzioni nelle migrazioni e non ha accesso.
  // F-352: quelle di scrittura fanno lo stesso con azienda e utente del contesto.
  await sql.unsafe(`GRANT SET ON PARAMETER app.sedi, app.tenant_id, app.user_id TO ${RUOLO_OWNER}`);
  for (const ruolo of Object.values(RUOLI_CRM)) {
    const limite = LIMITE_CONNESSIONI_CRM[ruolo];
    const opzioni = `${attributi} NOINHERIT${limite ? ` CONNECTION LIMIT ${String(limite)}` : ''}`;
    await sql.unsafe(
      (await esiste(ruolo))
        ? `ALTER ROLE ${ruolo} WITH ${opzioni}`
        : `CREATE ROLE ${ruolo} WITH NOLOGIN ${opzioni}`,
    );
    if (!limite) {
      // I proprietari delle funzioni non devono mai poter aprire una connessione: se per errore
      // uno dei due ricevesse l'accesso o una credenziale, questa passata li toglie.
      await sql.unsafe(`ALTER ROLE ${ruolo} WITH NOLOGIN PASSWORD NULL`);
      continue;
    }
    // Un calcolo pesante del CRM non deve fermare il programma (S-38).
    await sql.unsafe(`ALTER ROLE ${ruolo} SET statement_timeout = '15s'`);
    await sql.unsafe(`ALTER ROLE ${ruolo} SET idle_in_transaction_session_timeout = '30s'`);
  }
  // ── fine corsia B ──
}

// ── corsia B ──
/** Ruoli del CRM interno: due con accesso (servizio e comandi), due proprietari di funzioni. */
export const RUOLI_CRM = {
  app: 'crm_app',
  ops: 'crm_ops',
  lettore: 'crm_lettore',
  scrittore: 'crm_scrittore',
} as const;

const LIMITE_CONNESSIONI_CRM: Record<string, number | undefined> = {
  [RUOLI_CRM.app]: 10,
  [RUOLI_CRM.ops]: 2,
};

/** Schema delle funzioni del CRM che toccano dati del programma → ruolo che le possiede. */
const PROPRIETARI_FUNZIONI_CRM: Record<string, string> = {
  crm_lettura: RUOLI_CRM.lettore,
  crm_azioni: RUOLI_CRM.scrittore,
};

/**
 * F-340: le migrazioni creano le funzioni di `crm_lettura` e `crm_azioni` come `app_owner`, senza
 * `EXECUTE` per nessuno. Qui, con il superutente e in una sola transazione, ogni funzione passa
 * al ruolo senza accesso che deve possederla e solo dopo diventa eseguibile da `crm_app`.
 * Ripetibile: gira a ogni migrazione. `app_owner` non è membro di quei ruoli, quindi non può
 * farlo da sé (ed è voluto: nessuna appartenenza tra ruoli).
 */
export async function assegnaFunzioniCrm(urlAdmin: string, nomeDb: string): Promise<void> {
  await conAdmin(urlAdminPer(urlAdmin, nomeDb), (conn) =>
    conn.begin(async (sql) => {
      const funzioni = await sql<{ firma: string; schema: string }[]>`
        select p.oid::regprocedure::text as firma, n.nspname as schema
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ${sql(Object.keys(PROPRIETARI_FUNZIONI_CRM))}
        order by 1`;
      for (const f of funzioni) {
        const proprietario = PROPRIETARI_FUNZIONI_CRM[f.schema];
        if (!proprietario) continue;
        // `firma` viene da regprocedure: è già quotata dal server.
        await sql.unsafe(`ALTER FUNCTION ${f.firma} OWNER TO ${proprietario}`);
        await sql.unsafe(`REVOKE ALL ON FUNCTION ${f.firma} FROM PUBLIC`);
        await sql.unsafe(`GRANT EXECUTE ON FUNCTION ${f.firma} TO ${RUOLI_CRM.app}`);
      }
    }),
  );
}
// ── fine corsia B ──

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
  await assegnaFunzioniCrm(urlAdmin, nomeDb);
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
