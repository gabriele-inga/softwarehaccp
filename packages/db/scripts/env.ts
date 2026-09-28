import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Carica il `.env` della radice del monorepo, se presente. Le variabili già definite vincono. */
export function caricaEnv(): void {
  const file = fileURLToPath(new URL('../../../.env', import.meta.url));
  if (existsSync(file)) process.loadEnvFile(file);
}
