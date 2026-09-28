// `pnpm db:locale:ferma`: ferma il PostgreSQL locale di `.pgdata/` se è rimasto attivo.
import { fileURLToPath } from 'node:url';
import { fermaPgOrfano } from './pg-embedded.js';

const cartella = fileURLToPath(new URL('../../../.pgdata', import.meta.url));
console.log(
  (await fermaPgOrfano(cartella))
    ? 'PostgreSQL locale fermato.'
    : 'Nessun PostgreSQL locale attivo.',
);
