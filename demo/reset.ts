/**
 * `pnpm demo:reset`: cancella i dati della demo locale (`.demo/`, o `.demo-<offset>/` con
 * `HACCP_OFFSET_PORTE`). La demo deve essere ferma.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { portaOccupata, RADICE } from './ambiente.js';
import { porteDemo } from './porte.js';

const porte = porteDemo();

if (await portaOccupata(porte.api)) {
  console.error(
    `La demo sembra ancora avviata (porta ${String(porte.api)} in uso): fermala con Ctrl+C e riprova.`,
  );
  process.exit(1);
}
rmSync(join(RADICE, porte.cartella), {
  recursive: true,
  force: true,
  maxRetries: 10,
  retryDelay: 250,
});
console.log('Dati della demo cancellati: al prossimo `pnpm demo` si riparte da zero.');
