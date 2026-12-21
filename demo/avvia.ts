/**
 * `pnpm demo` (F-135): avvia in locale, senza Docker e senza `.env`, tutto ciò che serve per
 * provare l'applicazione. Dati conservati in `.demo/` tra un avvio e l'altro
 * (`pnpm demo:reset` per ripartire da zero). Ctrl+C per fermare.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { avviaAmbiente, RADICE } from './ambiente.js';
import { caricaDatiDemo, descriviDatiDemo } from './dati.js';
import { porteDemo } from './porte.js';

const PORTE = porteDemo();
const CARTELLA = join(RADICE, PORTE.cartella);

const ambiente = await avviaAmbiente({
  cartella: CARTELLA,
  ricreaDb: false,
  portaApi: PORTE.api,
  portaWeb: PORTE.web,
  worker: true,
  logApi: 'warn',
});

// Per `pnpm demo:dati` (ricarica a demo avviata).
writeFileSync(join(CARTELLA, 'stato.json'), JSON.stringify({ urlAdminDb: ambiente.urlAdminDb }));
let riepilogo: string;
try {
  riepilogo = descriviDatiDemo(
    await caricaDatiDemo({
      urlApi: `http://127.0.0.1:${String(PORTE.api)}`,
      urlWeb: ambiente.urlWeb,
      urlAdminDb: ambiente.urlAdminDb,
      databaseDellaDemo: true,
      file: join(CARTELLA, 'credenziali.json'),
    }),
  );
} catch (e) {
  riepilogo = `  Dati demo non caricati: ${e instanceof Error ? e.message : String(e)}`;
}

/** Versione del codice in esecuzione (per capire se la copia locale è aggiornata). */
function versione(): string {
  try {
    return execFileSync(
      'git',
      ['log', '-1', '--format=%h del %cd', '--date=format:%d/%m/%Y %H:%M'],
      {
        encoding: 'utf8',
      },
    ).trim();
  } catch {
    return 'sconosciuta';
  }
}

console.log(`
══════════════════════════════════════════════════════════════════════
  Registri HACCP — demo locale pronta (versione ${versione()})
  Apri ${ambiente.urlWeb}  (per la vista smartphone: strumenti per sviluppatori del browser)

  Azienda demo: Trattoria da Esempio S.r.l. (sede Via Roma 1)
${riepilogo}
  Si entra con email e password, senza codici. Puoi anche creare un account nuovo da /registrati.

  Le email (conferma, recupero password) NON partono: le trovi stampate
  qui sotto, con il collegamento da aprire nel browser.

  Documentazione API: ${ambiente.urlWeb}/api/docs
  Ctrl+C per fermare · pnpm demo:reset per cancellare i dati demo
══════════════════════════════════════════════════════════════════════
`);

let chiuso = false;
const chiudi = () => {
  if (chiuso) return;
  chiuso = true;
  void ambiente.ferma().then(() => process.exit(0));
};
process.on('SIGINT', chiudi);
process.on('SIGTERM', chiudi);
await ambiente.terminato;
process.exit(1);
