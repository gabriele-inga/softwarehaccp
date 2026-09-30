import { existsSync } from 'node:fs';
import { creaDb, leggiConfigDb } from '@haccp/db';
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

let worker: Worker;
try {
  worker = await avviaWorker({ url, db, jobs: creaJobs(config) });
} catch (e) {
  logConsole('errore', 'avvio del worker fallito (schema della coda installato? pnpm db:migrate)', {
    ...descriviErrore(e),
  });
  await chiudi();
  process.exit(1);
}

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    void worker
      .ferma()
      .then(chiudi)
      .then(() => process.exit(0));
  });
}
