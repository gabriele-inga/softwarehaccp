import { defineConfig, mergeConfig } from 'vitest/config';
import configVite from './vite.config.js';

/**
 * Prove del pacchetto. Le pagine (`src/web`) dichiarano da sé `jsdom` file per file; le prove del
 * servizio (`src/server`) girano in Node su un PostgreSQL embedded preparato una volta sola.
 */
export default mergeConfig(
  configVite,
  defineConfig({
    test: {
      globalSetup: ['./src/server/prova/setup-globale.ts'],
      // Avvio del PostgreSQL embedded, migrazioni e argon2 (64 MiB) richiedono qualche secondo.
      hookTimeout: 120_000,
      testTimeout: 60_000,
      // Un file alla volta: le prove del servizio condividono il database (blocchi, registro) e
      // il PC di sviluppo ha poca memoria (argon2 usa 64 MiB a verifica).
      fileParallelism: false,
    },
  }),
);
