import { existsSync } from 'node:fs';
import { buildApp } from './app.js';

const fileEnv = new URL('../../../.env', import.meta.url);
if (existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const host = process.env.API_HOST ?? '127.0.0.1';
const port = Number(process.env.API_PORT ?? 3000);

const app = buildApp({ logger: true });

try {
  await app.listen({ host, port });
} catch (errore) {
  app.log.error(errore);
  process.exit(1);
}

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    void app.close().then(() => process.exit(0));
  });
}
