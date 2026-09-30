import { existsSync } from 'node:fs';
import { creaDb, creaProduttoreCoda } from '@haccp/db';
import { CODA_EMAIL, schemaJobEmail } from '@haccp/shared';
import { buildApp } from './app.js';
import { creaAuth } from './auth/auth.js';
import { leggiConfigApi } from './config.js';
import { archivioS3 } from './file/archivio.js';

const fileEnv = new URL('../../../.env', import.meta.url);
if (existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const config = leggiConfigApi();
const { db, chiudi: chiudiDb } = creaDb(config.dbUrl);
const coda = await creaProduttoreCoda(config.dbUrl);
const chiudi = () => coda.ferma().then(chiudiDb);

// Un'email non accodata non deve far fallire registrazione o recupero password: si registra
// l'errore (l'utente può ripetere la richiesta).
let registraErrore: (e: unknown) => void = (e) => {
  console.error(e);
};
const auth = creaAuth({
  db,
  segreto: config.auth.segreto,
  baseUrl: config.auth.baseUrl,
  accodaEmail: async (job) => {
    try {
      await coda.accoda(CODA_EMAIL, schemaJobEmail.parse(job));
    } catch (e) {
      registraErrore(e);
    }
  },
});

const app = buildApp({
  db,
  auth,
  chiaveDueFattori: config.chiaveDueFattori,
  archivio: archivioS3(config.s3),
  dimensioneMaxFile: config.dimensioneMaxFile,
  documentazione: config.documentazione,
  fastify: { logger: true },
});
registraErrore = (e) => {
  app.log.error(e, 'email non accodata');
};

try {
  await app.listen({ host: config.host, port: config.porta });
} catch (errore) {
  app.log.error(errore);
  await chiudi();
  process.exit(1);
}

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    void app
      .close()
      .then(chiudi)
      .then(() => process.exit(0));
  });
}
