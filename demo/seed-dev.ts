/**
 * `pnpm db:seed:demo` (F-086): carica i dati demo "Trattoria da Esempio" nell'ambiente di
 * sviluppo di `pnpm dev` (variabili di `.env`), passando dall'api già avviata. Idempotente: se i
 * dati ci sono già ristampa le credenziali salvate. Mai in produzione.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { portaOccupata, RADICE } from './ambiente.js';
import { caricaDatiDemo, descriviDatiDemo } from './dati.js';

const fileEnv = join(RADICE, '.env');
if (existsSync(fileEnv)) process.loadEnvFile(fileEnv);
if (process.env.NODE_ENV === 'production') {
  console.error('I dati demo non si caricano con NODE_ENV=production.');
  process.exit(1);
}
const { DATABASE_URL, DATABASE_ADMIN_URL, AUTH_BASE_URL } = process.env;
if (!DATABASE_URL || !DATABASE_ADMIN_URL || !AUTH_BASE_URL) {
  console.error(
    'Servono DATABASE_URL, DATABASE_ADMIN_URL e AUTH_BASE_URL (copia .env.example in .env).',
  );
  process.exit(1);
}
const porta = Number(process.env.API_PORT ?? 3000);
const host = process.env.API_HOST ?? '127.0.0.1';
if (!(await portaOccupata(porta))) {
  console.error(`Avvia prima l'api con \`pnpm dev\` (porta ${String(porta)}).`);
  process.exit(1);
}
// Utente amministratore del server, sul database dell'applicazione (non su quello di servizio).
const urlAdminDb = new URL(DATABASE_ADMIN_URL);
urlAdminDb.pathname = new URL(DATABASE_URL).pathname;
const dati = await caricaDatiDemo({
  urlApi: `http://${host}:${String(porta)}`,
  urlWeb: AUTH_BASE_URL,
  urlAdminDb: urlAdminDb.toString(),
  databaseDellaDemo: false,
  file: join(RADICE, '.seed-demo', 'credenziali.json'),
});
console.log(descriviDatiDemo(dati));
