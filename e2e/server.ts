/**
 * Avvio dei servizi per gli E2E (F-014), usato come `webServer` di Playwright: lo stesso ambiente
 * di `pnpm demo` (F-135), ma con database ricreato da zero, porte dedicate e senza worker.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { avviaAmbiente } from '@haccp/demo/ambiente';
import { FILE_STATO, PORTA_API, PORTA_WEB, type StatoDb } from './ambiente.js';

const ambiente = await avviaAmbiente({
  cartella: dirname(FILE_STATO),
  ricreaDb: true,
  portaApi: PORTA_API,
  portaWeb: PORTA_WEB,
  worker: false,
  logApi: 'warn',
});
mkdirSync(dirname(FILE_STATO), { recursive: true });
const stato: StatoDb = { urlAdmin: ambiente.urlAdminDb };
writeFileSync(FILE_STATO, JSON.stringify(stato));

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    void ambiente.ferma().then(() => process.exit(0));
  });
}
await ambiente.terminato;
process.exit(1);
