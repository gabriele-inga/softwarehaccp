/**
 * PostgreSQL 16 reale (binari del pacchetto `embedded-postgres`) avviato senza Docker.
 * Alternativa a `infra/docker-compose.dev.yml` per sviluppo e test (Q-112).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

export interface OpzioniPgEmbedded {
  cartella: string;
  porta: number;
  utente: string;
  password: string;
  /** `false` ⇒ la cartella dati viene eliminata allo stop (usato dai test). */
  persistente: boolean;
  log?: (messaggio: string) => void;
}

export async function avviaPgEmbedded(
  o: OpzioniPgEmbedded,
): Promise<{ ferma: () => Promise<void> }> {
  const log = o.log ?? (() => undefined);
  const pg = new EmbeddedPostgres({
    databaseDir: o.cartella,
    port: o.porta,
    user: o.utente,
    password: o.password,
    authMethod: 'scram-sha-256',
    // La cartella temporanea la eliminiamo noi: su Windows `postgres` la tiene occupata per
    // qualche istante dopo lo stop e la rimozione immediata del pacchetto fallisce con EBUSY.
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    // Da root (container CI/cloud) `postgres` non parte: la cartella dati passa all'utente `postgres`.
    createPostgresUser: process.getuid?.() === 0,
    onLog: (m) => log(String(m)),
    onError: (e) => log(String(e)),
  });
  if (!existsSync(join(o.cartella, 'PG_VERSION'))) await pg.initialise();
  await pg.start();
  return {
    ferma: async () => {
      await pg.stop();
      if (!o.persistente) {
        await rm(o.cartella, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
      }
    },
  };
}

/**
 * Ferma un cluster rimasto attivo senza il processo Node che l'aveva avviato
 * (su Windows chiudere il terminale può lasciare `postgres` orfano).
 */
export async function fermaPgOrfano(cartella: string): Promise<boolean> {
  if (!existsSync(join(cartella, 'postmaster.pid'))) return false;
  // `binary.js` non è negli "exports" del pacchetto: lo si importa dal percorso risolto.
  const binari = new URL('./binary.js', import.meta.resolve('embedded-postgres'));
  const modulo = (await import(binari.href)) as {
    default: () => Promise<{ pg_ctl: string }>;
  };
  const { pg_ctl } = await modulo.default();
  execFileSync(pg_ctl, ['-D', cartella, 'stop', '-m', 'fast'], { stdio: 'inherit' });
  return true;
}
