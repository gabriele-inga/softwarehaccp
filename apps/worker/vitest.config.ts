import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./test/setup-globale.ts'],
    // Avvio/initdb del PostgreSQL embedded e migrazioni richiedono qualche secondo.
    hookTimeout: 120_000,
    testTimeout: 30_000,
    // I file condividono DB e code pg-boss (es. `email`): in parallelo il worker di un file
    // preleverebbe i job di un altro.
    fileParallelism: false,
  },
});
