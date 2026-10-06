/**
 * F-015: controllo di salute del worker per il container: esce con 0 se il battito
 * (`WORKER_BATTITO_FILE`) è più recente di tre intervalli, altrimenti con 1.
 */
import { BATTITO_SECONDI, battitoRecente } from './battito.js';

const file = process.argv[2] ?? process.env.WORKER_BATTITO_FILE;
if (!file) {
  console.error('Indica il file del battito (argomento o WORKER_BATTITO_FILE).');
  process.exit(2);
}
const ok = await battitoRecente(file, BATTITO_SECONDI * 3);
console.log(ok ? 'battito recente' : 'battito assente o vecchio');
process.exit(ok ? 0 : 1);
