/**
 * Avvio dei servizi per gli E2E (F-014), usato come `webServer` di Playwright: PostgreSQL 16
 * embedded temporaneo con DB migrato da zero, api e web (Vite) su porte dedicate. Nessun
 * servizio esterno richiesto; alla chiusura ferma tutto ed elimina i dati.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { setTimeout as attendi } from 'node:timers/promises';
import {
  applicaMigrazioni,
  assicuraRuoli,
  ricreaDatabase,
} from '../packages/db/src/amministrazione.js';
import { avviaPgEmbedded } from '../packages/db/scripts/pg-embedded.js';
import {
  CHIAVE_DUE_FATTORI_E2E,
  FILE_STATO,
  PORTA_API,
  PORTA_WEB,
  RADICE,
  URL_WEB,
  type StatoDb,
} from './ambiente.js';

function portaLibera(): Promise<number> {
  return new Promise((risolvi, rifiuta) => {
    const srv = createServer();
    srv.once('error', rifiuta);
    srv.listen(0, '127.0.0.1', () => {
      const a = srv.address();
      srv.close(() => {
        risolvi(typeof a === 'object' && a ? a.port : 0);
      });
    });
  });
}

// Cartella dati fissa, ripulita a ogni avvio: alla chiusura Playwright segnala anche `postgres`,
// che può fermarsi prima che questo processo riesca a eliminarla.
const cartellaPg = join(dirname(FILE_STATO), 'pg');
rmSync(cartellaPg, { recursive: true, force: true });
mkdirSync(dirname(FILE_STATO), { recursive: true });
const porta = await portaLibera();
const pg = await avviaPgEmbedded({
  cartella: cartellaPg,
  porta,
  utente: 'postgres',
  password: 'postgres',
  persistente: false,
});
const figli: ChildProcess[] = [];
let chiusura: Promise<void> | null = null;

function chiudi(): Promise<void> {
  chiusura ??= (async () => {
    for (const f of figli) f.kill('SIGTERM');
    await attendi(500);
    await pg.ferma().catch(() => undefined);
    rmSync(cartellaPg, { recursive: true, force: true });
  })();
  return chiusura;
}
for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    void chiudi().then(() => process.exit(0));
  });
}

try {
  const nomeDb = 'haccp_e2e';
  const passwordApp = 'app_user_e2e';
  const urlAdmin = `postgres://postgres:postgres@127.0.0.1:${String(porta)}/postgres`;
  await assicuraRuoli(urlAdmin, passwordApp);
  await ricreaDatabase(urlAdmin, nomeDb);
  await applicaMigrazioni(urlAdmin, nomeDb);
  const stato: StatoDb = {
    urlAdmin: `postgres://postgres:postgres@127.0.0.1:${String(porta)}/${nomeDb}`,
  };
  writeFileSync(FILE_STATO, JSON.stringify(stato));

  const env = {
    ...process.env,
    NODE_ENV: 'development',
    API_HOST: '127.0.0.1',
    API_PORT: String(PORTA_API),
    API_DOCS: 'false',
    DATABASE_URL: `postgres://app_user:${passwordApp}@127.0.0.1:${String(porta)}/${nomeDb}`,
    AUTH_SECRET: 'segreto-degli-e2e-lungo-almeno-32-caratteri',
    AUTH_BASE_URL: URL_WEB,
    DUE_FATTORI_CHIAVE: CHIAVE_DUE_FATTORI_E2E,
    // Lo storage non serve ai test di accesso: il client S3 non si collega all'avvio.
    S3_ENDPOINT: 'http://127.0.0.1:9',
    S3_BUCKET: 'haccp-e2e',
    S3_ACCESS_KEY: 'e2e-chiave',
    S3_SECRET_KEY: 'e2e-segreto',
    API_PROXY_TARGET: `http://127.0.0.1:${String(PORTA_API)}`,
  };
  const avvia = (cartella: string, argomenti: string[]) => {
    const figlio = spawn(process.execPath, argomenti, {
      cwd: join(RADICE, cartella),
      env,
      stdio: 'inherit',
    });
    figli.push(figlio);
    figlio.once('exit', (codice) => {
      if (!chiusura) {
        console.error(`[e2e] ${cartella} terminato (${String(codice)})`);
        void chiudi().then(() => process.exit(1));
      }
    });
  };

  avvia('apps/api', ['--import', 'tsx', 'src/main.ts']);
  // Il web parte quando l'api risponde: Playwright aspetta solo l'URL del web.
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${String(PORTA_API)}/api/v1/ping`)).ok) break;
    } catch {
      // non ancora in ascolto
    }
    if (i > 120) throw new Error('api non raggiungibile');
    await attendi(250);
  }
  avvia('apps/web', [
    join(RADICE, 'apps/web/node_modules/vite/bin/vite.js'),
    '--port',
    String(PORTA_WEB),
    '--strictPort',
  ]);
} catch (e) {
  console.error(e);
  await chiudi();
  process.exit(1);
}
