/**
 * Avvio dei servizi per gli E2E (F-014), usato come `webServer` di Playwright: lo stesso ambiente
 * di `pnpm demo` (F-135), ma con database ricreato da zero, porte dedicate e senza worker.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname } from 'node:path';
import { avviaAmbiente } from '@haccp/demo/ambiente';
import { caricaDatiDemo } from '@haccp/demo/dati';
import postgres from 'postgres';
import {
  FILE_DEMO,
  FILE_STATO,
  PORTA_API,
  PORTA_PRONTO,
  PORTA_WEB,
  type StatoDb,
} from './ambiente.js';

// Credenziali di una esecuzione precedente: mai usarle con il DB appena ricreato.
rmSync(FILE_DEMO, { force: true });

const ambiente = await avviaAmbiente({
  cartella: dirname(FILE_STATO),
  ricreaDb: true,
  portaApi: PORTA_API,
  portaWeb: PORTA_WEB,
  worker: false,
  logApi: 'warn',
  limitiAccesso: false,
});
mkdirSync(dirname(FILE_STATO), { recursive: true });
const stato: StatoDb = { urlAdmin: ambiente.urlAdminDb };
writeFileSync(FILE_STATO, JSON.stringify(stato));

// Dati demo (F-136) caricati due volte: la seconda non deve duplicare nulla (verificato nei test).
const opzioniDemo = {
  urlApi: `http://127.0.0.1:${String(PORTA_API)}`,
  urlWeb: ambiente.urlWeb,
  urlAdminDb: ambiente.urlAdminDb,
  file: FILE_DEMO,
};
await caricaDatiDemo(opzioniDemo);
await caricaDatiDemo(opzioniDemo);

// F-277: nella demo vera il giro guidato parte al primo ingresso di ogni utente. Qui gli utenti
// demo li usano tutte le prove, in parallelo: risultano averlo già visto. Le prove del giro
// (giro.spec.ts) creano i propri utenti.
const sql = postgres(ambiente.urlAdminDb, { max: 1, onnotice: () => undefined });
await sql`update utente set giro_iniziale_il = now()`;
await sql.end();

// Tutto pronto: Playwright può iniziare.
const pronto = createServer((_req, res) => {
  res.end('pronto');
}).listen(PORTA_PRONTO, '127.0.0.1');

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    pronto.close();
    void ambiente.ferma().then(() => process.exit(0));
  });
}
await ambiente.terminato;
process.exit(1);
