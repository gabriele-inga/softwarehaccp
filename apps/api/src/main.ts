import { existsSync } from 'node:fs';
import { creaDb, creaProduttoreCoda } from '@haccp/db';
import {
  CODA_EMAIL,
  CODA_SCANSIONE_FILE,
  CODA_EXPORT,
  CODA_SMISTA_NOTIFICHE,
  schemaJobEmail,
  creaTracciatoErrori,
  schemaJobExport,
  schemaJobScansione,
  type JobEmail,
  type JobScansione,
} from '@haccp/shared';
import { buildApp } from './app.js';
import { creaAuth } from './auth/auth.js';
import { leggiConfigApi } from './config.js';
import { battitoWorkerDaFile, opzioniLog } from './osservabilita.js';
import { archivioS3 } from './file/archivio.js';
import { archivioLocale, CARTELLA_FILE_LOCALI_DEFAULT } from './file/archivio-locale.js';
import { createHmac } from 'node:crypto';

const fileEnv = new URL('../../../.env', import.meta.url);
// `HACCP_ENV_FILE=0`: configurazione solo dall'ambiente (es. `pnpm demo`, test E2E).
if (process.env.HACCP_ENV_FILE !== '0' && existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const config = leggiConfigApi();
const { db, chiudi: chiudiDb } = creaDb(config.dbUrl);
// F-271: se il database si ferma l'api resta accesa e lo scrive nei log; poi riprende da sola.
let erroreCoda: (e: unknown) => void = (e) => {
  console.error(e);
};
const coda = await creaProduttoreCoda(config.dbUrl, (e) => {
  erroreCoda(e);
});
const chiudi = () => coda.ferma().then(chiudiDb);
let inChiusura = false;

// Un'email non accodata non deve far fallire registrazione o recupero password: si registra
// l'errore (l'utente può ripetere la richiesta).
let registraErrore: (e: unknown) => void = (e) => {
  console.error(e);
};
const accodaEmail = async (job: JobEmail) => {
  try {
    await coda.accoda(CODA_EMAIL, schemaJobEmail.parse(job));
  } catch (e) {
    registraErrore(e);
  }
};
const auth = creaAuth({
  db,
  segreto: config.auth.segreto,
  baseUrl: config.auth.baseUrl,
  accodaEmail,
});

const app = buildApp({
  db,
  auth,
  accodaEmail,
  urlApp: config.auth.baseUrl,
  subResponsabili: config.subResponsabili,
  ...(config.chiavePubblicaPush ? { chiavePubblicaPush: config.chiavePubblicaPush } : {}),
  // F-076: la richiesta è già salvata; se l'accodamento fallisce l'errore torna all'utente.
  accodaExport: async (job) => {
    await coda.accoda(CODA_EXPORT, schemaJobExport.parse(job));
  },
  // F-069: un errore qui non tocca la registrazione già salvata; il giro del worker recupera.
  smistaNotifiche: async (tenantId) => {
    try {
      await coda.accoda(CODA_SMISTA_NOTIFICHE, { tenantId });
    } catch (e) {
      registraErrore(e);
    }
  },
  archivio:
    config.storage.tipo === 's3'
      ? archivioS3(config.storage)
      : archivioLocale({
          cartella: config.storage.cartella ?? CARTELLA_FILE_LOCALI_DEFAULT,
          urlBase: config.auth.baseUrl,
          segreto: createHmac('sha256', config.auth.segreto).update('file-locali').digest('hex'),
          dimensioneMax: config.dimensioneMaxFile,
        }),
  dimensioneMaxFile: config.dimensioneMaxFile,
  documentazione: config.documentazione,
  fastify: { ...opzioniLog(config.log.livello), trustProxy: config.sicurezza.trustProxy },
  limitiAccesso: config.sicurezza.limitiAccesso,
  loginFallitiPerIp: config.sicurezza.loginFallitiPerIp,
  ...(config.antivirus
    ? {
        accodaScansione: async (job: JobScansione) => {
          await coda.accoda(CODA_SCANSIONE_FILE, schemaJobScansione.parse(job));
        },
      }
    : {}),
  hsts: config.sicurezza.hsts,
  ...(config.battitoWorkerFile
    ? { battitoWorker: battitoWorkerDaFile(config.battitoWorkerFile) }
    : {}),
  tracciatoErrori: creaTracciatoErrori({
    dsn: config.log.dsnErrori,
    ambiente: config.log.ambiente,
    rilascio: process.env.npm_package_version,
  }),
});
registraErrore = (e) => {
  app.log.error(e, 'email non accodata');
};
erroreCoda = (e) => {
  // Durante l'arresto il database può chiudersi per primo: niente allarmi.
  if (!inChiusura) app.log.error(e, 'connessione alla coda dei job caduta');
};

try {
  await app.listen({ host: config.host, port: config.porta });
} catch (errore) {
  app.log.error(errore);
  await chiudi();
  process.exit(1);
}

// Ctrl+C in un terminale può arrivare insieme a SIGTERM (es. da `pnpm demo`): si chiude una volta.
for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    if (inChiusura) return;
    inChiusura = true;
    void app
      .close()
      .then(chiudi)
      .then(() => process.exit(0));
  });
}
