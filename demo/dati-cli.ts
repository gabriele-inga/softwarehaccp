/** `pnpm demo:dati`: carica (se mancano) e stampa i dati demo; la demo deve essere avviata. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { portaOccupata, RADICE } from './ambiente.js';
import { caricaDatiDemo, descriviDatiDemo } from './dati.js';
import { porteDemo } from './porte.js';

const porte = porteDemo();
const cartella = join(RADICE, porte.cartella);
const stato = join(cartella, 'stato.json');
if (!(await portaOccupata(porte.api)) || !existsSync(stato)) {
  console.error('Avvia prima la demo con `pnpm demo` (in un altro terminale).');
  process.exit(1);
}
const { urlAdminDb } = JSON.parse(readFileSync(stato, 'utf8')) as { urlAdminDb: string };
const dati = await caricaDatiDemo({
  urlApi: `http://127.0.0.1:${String(porte.api)}`,
  urlWeb: `http://localhost:${String(porte.web)}`,
  urlAdminDb,
  databaseDellaDemo: true,
  file: join(cartella, 'credenziali.json'),
});
console.log(descriviDatiDemo(dati));
