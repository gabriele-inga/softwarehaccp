/**
 * `pnpm demo` (F-135): avvia in locale, senza Docker e senza `.env`, tutto ciò che serve per
 * provare l'applicazione. Dati conservati in `.demo/` tra un avvio e l'altro
 * (`pnpm demo:reset` per ripartire da zero). Ctrl+C per fermare.
 */
import { join } from 'node:path';
import { avviaAmbiente, RADICE } from './ambiente.js';

const ambiente = await avviaAmbiente({
  cartella: join(RADICE, '.demo'),
  ricreaDb: false,
  portaApi: 3000,
  portaWeb: 5173,
  worker: true,
  logApi: 'warn',
});

console.log(`
══════════════════════════════════════════════════════════════════════
  Registri HACCP — demo locale pronta
  Apri ${ambiente.urlWeb}  (per la vista smartphone: strumenti per sviluppatori del browser)

  Primo accesso: crea un account su ${ambiente.urlWeb}/registrati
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
