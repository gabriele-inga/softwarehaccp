import { existsSync } from 'node:fs';
import { creaDb } from '@haccp/db';
import { buildApp } from './app.js';
import { creaAuth } from './auth/auth.js';
import { leggiConfigApi } from './config.js';

const fileEnv = new URL('../../../.env', import.meta.url);
if (existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const config = leggiConfigApi();
const { db, chiudi } = creaDb(config.dbUrl);
const auth = creaAuth({ db, segreto: config.auth.segreto, baseUrl: config.auth.baseUrl });

const app = buildApp({
  db,
  auth,
  documentazione: config.documentazione,
  fastify: { logger: true },
});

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
