import { defineConfig } from 'drizzle-kit';

// Usato solo da `drizzle-kit generate` (nessuna connessione al DB).
// Le migrazioni si applicano con `pnpm db:migrate` (scripts/migra.ts), mai con `drizzle-kit push`.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './migrations',
});
