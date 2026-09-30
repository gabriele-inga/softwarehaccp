/** `pnpm demo:reset`: cancella i dati della demo locale (`.demo/`). La demo deve essere ferma. */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { portaOccupata, RADICE } from './ambiente.js';

if (await portaOccupata(3000)) {
  console.error('La demo sembra ancora avviata (porta 3000 in uso): fermala con Ctrl+C e riprova.');
  process.exit(1);
}
rmSync(join(RADICE, '.demo'), { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
console.log('Dati della demo cancellati: al prossimo `pnpm demo` si riparte da zero.');
