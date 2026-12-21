/**
 * Setup globale dei test di integrazione: DB ricreato da zero e migrato a ogni esecuzione.
 * - Se sono definite DATABASE_URL_TEST e DATABASE_ADMIN_URL (un PostgreSQL già avviato, CI) usa quel cluster.
 * - Altrimenti avvia un PostgreSQL 16 embedded temporaneo su una porta libera (Q-112).
 */
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import {
  applicaMigrazioni,
  assicuraRuoli,
  leggiDestinazione,
  ricreaDatabase,
} from '../src/amministrazione.js';
import { caricaEnv } from '../scripts/env.js';
import { avviaPgEmbedded } from '../scripts/pg-embedded.js';

declare module 'vitest' {
  export interface ProvidedContext {
    dbTest: { url: string; urlAdmin: string };
  }
}

function portaLibera(): Promise<number> {
  return new Promise((risolvi, rifiuta) => {
    const srv = createServer();
    srv.once('error', rifiuta);
    srv.listen(0, '127.0.0.1', () => {
      const indirizzo = srv.address();
      const porta = typeof indirizzo === 'object' && indirizzo ? indirizzo.port : 0;
      srv.close(() => risolvi(porta));
    });
  });
}

/** Sostituisce il nome del database nell'URL applicativo con `<nome>_<suffisso>`. */
function conSuffisso(url: string, suffisso: string | undefined): string {
  if (!suffisso) return url;
  const u = new URL(url);
  u.pathname = `${u.pathname}_${suffisso}`;
  return u.toString();
}

/**
 * Crea il setup globale. `suffissoDb` dà a ogni pacchetto il proprio DB di test sullo stesso
 * cluster (es. `haccp_test_api`): `pnpm -r test` esegue i pacchetti in parallelo.
 */
export function creaSetupGlobale(opzioni: { suffissoDb?: string } = {}) {
  return (project: TestProject) => setup(project, opzioni.suffissoDb);
}

export default creaSetupGlobale();

async function setup(
  project: TestProject,
  suffissoDb: string | undefined,
): Promise<() => Promise<void>> {
  caricaEnv();
  let url = process.env.DATABASE_URL_TEST;
  let urlAdmin = process.env.DATABASE_ADMIN_URL;
  let ferma = (): Promise<void> => Promise.resolve();

  if (!url || !urlAdmin) {
    const porta = await portaLibera();
    const pg = await avviaPgEmbedded({
      cartella: mkdtempSync(join(tmpdir(), 'haccp-pg-test-')),
      porta,
      utente: 'postgres',
      password: 'postgres',
      persistente: false,
    });
    ferma = pg.ferma;
    // `embedded-postgres` chiama `process.exit(0)` su `beforeExit`: senza questa riga una suite
    // con prove rosse uscirebbe con 0. Il cluster a quel punto è già fermo.
    process.prependListener('beforeExit', () => {
      if (process.exitCode) process.exit();
    });
    url = `postgres://app_user:app_user_test@127.0.0.1:${String(porta)}/haccp_test`;
    urlAdmin = `postgres://postgres:postgres@127.0.0.1:${String(porta)}/postgres`;
  }

  url = conSuffisso(url, suffissoDb);
  const { nomeDb, password } = leggiDestinazione(url);
  if (!nomeDb.includes('test')) {
    throw new Error(
      `Rifiuto di ricreare "${nomeDb}": il DB dei test deve contenere "test" nel nome`,
    );
  }
  try {
    await assicuraRuoli(urlAdmin, password);
    await ricreaDatabase(urlAdmin, nomeDb);
    await applicaMigrazioni(urlAdmin, nomeDb);
  } catch (e) {
    await ferma();
    throw e;
  }

  project.provide('dbTest', { url, urlAdmin });
  return ferma;
}
