/**
 * Base di tutte le prove del CRM (`import { test, expect } from './fixture.js'`).
 * - `operatore`: un operatore attivato solo per questa prova (può cambiare password, bloccarsi…);
 * - `operatoreDiProcesso`: uno per processo di Playwright, già pronto, per le prove che non toccano
 *   l'account (elenco, scheda, note…);
 * - `operatori`: creazione, codici, tempo che passa, registro, email;
 * - `rete`: indirizzo di partenza della prova e risposte viste.
 * Un controllo automatico fa fallire qualunque prova se nella pagina c'è un errore, se una
 * richiesta fallisce o esce dal CRM, o se il servizio manda un dato che non deve uscire.
 */
import { test as base, expect, type BrowserContext } from '@playwright/test';
import { SEGNAPOSTI_CRM } from '@haccp/demo/dati/crm';
import { statoCrm, URL_CRM } from './ambiente.js';
import { Operatori, type OperatoreCrm } from './operatori.js';
import { avviaRete, type Rete } from './rete.js';

export { expect };

export interface Controllo {
  /** Sorveglia anche un secondo browser aperto dalla prova. */
  segui(contesto: BrowserContext): void;
}

/** Ciò che la console scrive per ogni risposta 4xx/5xx: gli stati si controllano a parte. */
const RISPOSTA_IN_CONSOLE = /^Failed to load resource: the server responded with a status of/;

/** Richiesta annullata dalla pagina, come la chiamano Chromium e Firefox. */
const ANNULLATA = ['net::ERR_ABORTED', 'NS_BINDING_ABORTED'];

function sorveglia(contesto: BrowserContext, problemi: string[]): void {
  contesto.on('console', (m) => {
    if (m.type() === 'error' && !RISPOSTA_IN_CONSOLE.test(m.text())) {
      problemi.push(`console: ${m.text()}`);
    }
  });
  contesto.on('weberror', (e) => problemi.push(`errore nella pagina: ${e.error().message}`));
  contesto.on('request', (r) => {
    const url = new URL(r.url());
    if (url.origin !== URL_CRM && url.protocol !== 'about:') {
      problemi.push(`richiesta fuori dal CRM: ${r.url()}`);
    }
  });
  contesto.on('requestfailed', (r) => {
    const motivo = r.failure()?.errorText ?? '';
    // Richiesta annullata dalla pagina stessa (cambio di pagina, lettura non più necessaria).
    if (!ANNULLATA.includes(motivo)) {
      problemi.push(`richiesta fallita: ${r.method()} ${r.url()} ${motivo}`);
    }
  });
}

function problemiDelleRisposte(rete: Rete): string[] {
  const problemi = rete.estranee.map((u) => `richiesta fuori dal CRM: ${u}`);
  for (const { metodo, percorso, stato, corpo } of rete.risposte) {
    const dove = `${metodo} ${percorso}`;
    const dati = percorso.startsWith('/api/');
    if (stato >= 500 || (stato >= 400 && !dati)) problemi.push(`${dove}: ${String(stato)}`);
    for (const [quale, testo] of Object.entries(SEGNAPOSTI_CRM)) {
      if (dati && corpo.includes(testo))
        problemi.push(`${dove}: contiene il segnaposto «${quale}»`);
    }
  }
  return problemi;
}

export const test = base.extend<
  { rete: Rete; operatore: OperatoreCrm; controllo: Controllo },
  { operatori: Operatori; operatoreDiProcesso: OperatoreCrm }
>({
  operatori: [
    // eslint-disable-next-line no-empty-pattern -- Playwright vuole il primo parametro destrutturato
    async ({}, use) => {
      const o = new Operatori();
      await use(o);
      await o.chiudi();
    },
    { scope: 'worker' },
  ],
  operatoreDiProcesso: [
    async ({ operatori }, use, info) => {
      // Più processi degli operatori preparati da `e2e/server.ts`: se ne attiva un altro.
      await use(statoCrm().operatori[info.parallelIndex] ?? (await operatori.attivato()));
    },
    { scope: 'worker' },
  ],
  operatore: async ({ operatori }, use) => {
    await use(await operatori.attivato());
  },
  // eslint-disable-next-line no-empty-pattern -- come sopra
  rete: async ({}, use) => {
    const rete = await avviaRete();
    await use(rete);
    await rete.ferma();
  },
  // Vale anche per i contesti aperti con `browser.newContext()`.
  proxy: async ({ rete }, use) => {
    await use({ server: rete.server });
  },
  controllo: [
    async ({ context, rete }, use) => {
      const problemi: string[] = [];
      sorveglia(context, problemi);
      await use({
        segui: (altro) => {
          sorveglia(altro, problemi);
        },
      });
      expect([...problemi, ...problemiDelleRisposte(rete)], 'console, rete e dati').toEqual([]);
    },
    { auto: true },
  ],
});
