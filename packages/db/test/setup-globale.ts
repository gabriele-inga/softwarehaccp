/**
 * Setup globale dei test di integrazione: DB ricreato da zero e migrato a ogni esecuzione.
 * - Se sono definite DATABASE_URL_TEST e DATABASE_ADMIN_URL (Docker, CI) usa quel cluster.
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

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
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
    url = `postgres://app_user:app_user_test@127.0.0.1:${String(porta)}/haccp_test`;
    urlAdmin = `postgres://postgres:postgres@127.0.0.1:${String(porta)}/postgres`;
  }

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
