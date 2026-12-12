/**
 * F-094: stampa una nuova coppia di chiavi VAPID per le notifiche push
 * (`pnpm --filter @haccp/worker vapid`). Si generano una volta per installazione: cambiarle
 * invalida le iscrizioni dei browser.
 */
import { generaChiaviVapid } from './web-push.js';

const { pubblica, privata } = generaChiaviVapid();
process.stdout.write(`VAPID_PUBLIC_KEY=${pubblica}\nVAPID_PRIVATE_KEY=${privata}\n`);
