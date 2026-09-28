// `pnpm db:locale`: avvia PostgreSQL 16 locale senza Docker, con i dati in `.pgdata/` (radice).
// Porta e credenziali del superutente sono lette da DATABASE_ADMIN_URL. Ctrl+C per fermarlo.
import { fileURLToPath } from 'node:url';
import { caricaEnv } from './env.js';
import { avviaPgEmbedded } from './pg-embedded.js';

caricaEnv();
const admin = process.env.DATABASE_ADMIN_URL;
if (!admin) throw new Error('DATABASE_ADMIN_URL mancante (vedi .env.example)');
const u = new URL(admin);

const pg = await avviaPgEmbedded({
  cartella: fileURLToPath(new URL('../../../.pgdata', import.meta.url)),
  porta: Number(u.port || 5432),
  utente: decodeURIComponent(u.username),
  password: decodeURIComponent(u.password),
  persistente: true,
  log: (m) => console.log(m),
});
console.log(`PostgreSQL in ascolto su ${u.hostname}:${u.port || 5432}. Ctrl+C per fermarlo.`);

const ferma = () => {
  void pg.ferma().finally(() => process.exit(0));
};
process.on('SIGINT', ferma);
process.on('SIGTERM', ferma);
