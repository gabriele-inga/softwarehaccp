/** `pnpm --filter @haccp/crm crm:riepiloghi-ricalcola` (docs/12-crm.md §6.10). */
import { eseguiRicalcolo } from '../src/server/comandi/ricalcola.js';

process.exit(
  await eseguiRicalcolo(process.argv.slice(2), (riga) => {
    process.stdout.write(`${riga}\n`);
  }),
);
