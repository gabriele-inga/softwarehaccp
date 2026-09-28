// `pnpm db:migrate`: assicura i ruoli e applica le migrazioni pendenti come app_owner.
import { applicaMigrazioni, assicuraRuoli, leggiDestinazione } from '../src/amministrazione.js';
import { leggiConfigDb } from '../src/config.js';
import { caricaEnv } from './env.js';

caricaEnv();
const { url, urlAdmin } = leggiConfigDb();
if (!urlAdmin) throw new Error('DATABASE_ADMIN_URL mancante: serve un superutente per migrare');
const { nomeDb, password } = leggiDestinazione(url);

await assicuraRuoli(urlAdmin, password);
await applicaMigrazioni(urlAdmin, nomeDb);
console.log(`Migrazioni applicate a "${nomeDb}".`);
