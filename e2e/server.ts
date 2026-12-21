/**
 * Avvio dei servizi per gli E2E (F-014), usato come `webServer` di Playwright: lo stesso ambiente
 * di `pnpm demo` (F-135), ma con database ricreato da zero, porte dedicate e senza worker.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { avviaAmbiente } from '@haccp/demo/ambiente';
import { avviaCrm, type CredenzialiCrm, type Crm } from '@haccp/demo/crm';
import { caricaDatiDemo } from '@haccp/demo/dati';
import { ripristinaGiroCrm, seminaCrmCommerciale } from '@haccp/demo/dati/crm';
import { porteCrmE2e } from '@haccp/demo/porte';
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
  databaseDellaDemo: true,
  file: FILE_DEMO,
};
await caricaDatiDemo(opzioniDemo);
await caricaDatiDemo(opzioniDemo);

// F-277: nella demo vera il giro guidato parte al primo ingresso di ogni utente. Qui gli utenti
// demo li usano tutte le prove, in parallelo: risultano averlo già visto. Le prove del giro
// (giro.spec.ts) creano i propri utenti.
const sql = postgres(ambiente.urlAdminDb, { max: 1, onnotice: () => undefined });
await sql`update utente set giro_iniziale_il = now()`;
// ── CRM interno (F-344, docs/12-crm.md §7.5) ──
// Le aziende di esempio del CRM tengono il loro giro guidato: le prove ne contano i passi.
await ripristinaGiroCrm(sql);
await sql.end();

// Servizio del CRM con la pagina costruita da capo (così le prove vedono sempre le pagine
// attuali), un operatore attivato per ogni processo di Playwright e i dati commerciali di
// esempio. Tutto in `crm.json` nella cartella di stato. Le email di avviso finiscono nella
// cartella `crm-email/` accanto.
const OPERATORI_CRM = Number(process.env.HACCP_E2E_CRM_OPERATORI ?? '4');
// Il database qui è nuovo: la copia di controllo del registro del giro prima darebbe un falso allarme.
rmSync(join(dirname(FILE_STATO), 'crm-ancore'), { recursive: true, force: true });
const crm: Crm = await avviaCrm({
  urlAdminDb: ambiente.urlAdminDb,
  cartella: dirname(FILE_STATO),
  portaServizio: porteCrmE2e().servizio,
  portaWeb: null,
  ricostruisci: true,
  // Tutte le prove arrivano da 127.0.0.1: soglia larga ma dentro i limiti ammessi (10–300).
  limiteAccessiIndirizzo: 300,
  massimoOperatori: OPERATORI_CRM + 2,
  stampaEmail: false,
});
const operatoriCrm: (CredenzialiCrm & { id: string })[] = [];
for (let i = 0; i < OPERATORI_CRM; i++) {
  const { id, collegamento } = await crm.creaOperatore(
    `Operatore E2E ${String(i + 1)}`,
    `operatore.e2e.${String(i + 1)}@example.test`,
  );
  // Ogni attivazione da un indirizzo locale suo: il limite per indirizzo resta quello vero.
  operatoriCrm.push({ id, ...(await crm.attiva(collegamento, `127.0.0.${String(10 + i)}`)) });
}
const sqlCrm = postgres(ambiente.urlAdminDb, { max: 1, onnotice: () => undefined });
await seminaCrmCommerciale(sqlCrm, operatoriCrm[0]?.id ?? '');
await sqlCrm.end();
writeFileSync(
  join(dirname(FILE_STATO), 'crm.json'),
  JSON.stringify({
    url: crm.url,
    operatori: operatoriCrm,
    email: join(dirname(FILE_STATO), 'crm-email'),
  }),
  { mode: 0o600 },
);
// ── fine CRM interno ──

// Tutto pronto: Playwright può iniziare.
const pronto = createServer((_req, res) => {
  res.end('pronto');
}).listen(PORTA_PRONTO, '127.0.0.1');

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    pronto.close();
    void crm
      .ferma()
      .then(() => ambiente.ferma())
      .then(() => process.exit(0));
  });
}
await Promise.race([ambiente.terminato, crm.terminato]);
await crm.ferma();
await ambiente.ferma();
process.exit(1);
