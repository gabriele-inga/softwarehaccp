// `pnpm db:migrate`: assicura i ruoli e il database (F-090: lo crea se manca, di proprietà di
// app_owner) e applica le migrazioni pendenti come app_owner.
import {
  applicaMigrazioni,
  assicuraDatabase,
  assicuraRuoli,
  leggiDestinazione,
} from '../src/amministrazione.js';
import { leggiConfigDb } from '../src/config.js';
import { caricaEnv } from './env.js';

caricaEnv();
const { url, urlAdmin } = leggiConfigDb();
if (!urlAdmin) throw new Error('DATABASE_ADMIN_URL mancante: serve un superutente per migrare');
const { nomeDb, password } = leggiDestinazione(url);

await assicuraRuoli(urlAdmin, password);
await assicuraDatabase(urlAdmin, nomeDb);
await applicaMigrazioni(urlAdmin, nomeDb);
console.log(`Migrazioni applicate a "${nomeDb}".`);
