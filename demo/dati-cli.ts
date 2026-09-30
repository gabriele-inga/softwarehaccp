/** `pnpm demo:dati`: carica (se mancano) e stampa i dati demo; la demo deve essere avviata. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { portaOccupata, RADICE } from './ambiente.js';
import { caricaDatiDemo, descriviDatiDemo } from './dati.js';

const cartella = join(RADICE, '.demo');
const stato = join(cartella, 'stato.json');
if (!(await portaOccupata(3000)) || !existsSync(stato)) {
  console.error('Avvia prima la demo con `pnpm demo` (in un altro terminale).');
  process.exit(1);
}
const { urlAdminDb } = JSON.parse(readFileSync(stato, 'utf8')) as { urlAdminDb: string };
const dati = await caricaDatiDemo({
  urlApi: 'http://127.0.0.1:3000',
  urlWeb: 'http://localhost:5173',
  urlAdminDb,
  file: join(cartella, 'credenziali.json'),
});
console.log(descriviDatiDemo(dati));
