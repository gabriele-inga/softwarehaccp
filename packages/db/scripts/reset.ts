// `pnpm db:reset`: elimina e ricrea VUOTO il database dell'ambiente corrente (poi `pnpm db:migrate`).
import { assicuraRuoli, leggiDestinazione, ricreaDatabase } from '../src/amministrazione.js';
import { leggiConfigDb } from '../src/config.js';
import { caricaEnv } from './env.js';

caricaEnv();
if (process.env.NODE_ENV === 'production' && !process.argv.includes('--forza')) {
  console.error('db:reset rifiutato in produzione (usa --forza solo se sai cosa stai facendo).');
  process.exit(1);
}
const { url, urlAdmin } = leggiConfigDb();
if (!urlAdmin) throw new Error('DATABASE_ADMIN_URL mancante: serve un superutente per il reset');
const { nomeDb, password } = leggiDestinazione(url);

await assicuraRuoli(urlAdmin, password);
await ricreaDatabase(urlAdmin, nomeDb);
console.log(`Database "${nomeDb}" ricreato vuoto. Ora esegui: pnpm db:migrate`);
