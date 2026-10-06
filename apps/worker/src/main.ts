import { existsSync } from 'node:fs';
import { creaDb, leggiConfigDb } from '@haccp/db';
import { creaTracciatoErrori } from '@haccp/shared';
import { avviaBattito } from './battito.js';
import { leggiConfigWorker } from './config.js';
import { creaJobs } from './jobs.js';
import { descriviErrore, logConsole } from './log.js';
import { avviaWorker, type Worker } from './worker.js';

const fileEnv = new URL('../../../.env', import.meta.url);
// `HACCP_ENV_FILE=0`: configurazione solo dall'ambiente (es. `pnpm demo`, test E2E).
if (process.env.HACCP_ENV_FILE !== '0' && existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const { url } = leggiConfigDb();
const config = leggiConfigWorker();
const { db, chiudi } = creaDb(url, { max: 5 });

const tracciatoErrori = creaTracciatoErrori({
  dsn: config.errori.dsn,
  ambiente: config.errori.ambiente,
  rilascio: process.env.npm_package_version,
});
let worker: Worker;
try {
  worker = await avviaWorker({ url, db, jobs: creaJobs(config), tracciatoErrori });
} catch (e) {
  logConsole('errore', 'avvio del worker fallito (schema della coda installato? pnpm db:migrate)', {
    ...descriviErrore(e),
  });
  await chiudi();
  process.exit(1);
}

// F-015: battito (DB raggiungibile e, se configurato, file per il controllo del container).
const battito = avviaBattito({ db, file: config.battitoFile, log: logConsole });

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    battito.ferma();
    void worker
      .ferma()
      .then(chiudi)
      .then(() => process.exit(0));
  });
}
