/**
 * Dati demo dei moduli della corsia A (Percorso 6, vedi CLAUDE.md "Lavoro in parallelo").
 * Ogni modulo ha il suo file `demo/dati/<modulo>.ts` con `export async function semina…(ctx)`
 * e si aggiunge qui sotto, in ordine di dipendenza. Questo file lo modifica solo la corsia A.
 */
import type { ContestoDemo } from './base.js';
import { seminaDatiLegali } from './dati-legali.js';
import { seminaEventi } from './eventi.js';
import { seminaManuali } from './manuali.js';
import { seminaPulizie } from './pulizie.js';
import { seminaRiesame } from './riesame.js';
import { seminaStrumenti } from './strumenti.js';

export async function seminaCorsiaA(ctx: ContestoDemo): Promise<void> {
  // F-174: manuale HACCP della sede, approvato con firma.
  await seminaManuali(ctx);
  // F-173: storico di pulizie e sanificazioni per addetto.
  await seminaPulizie(ctx);

  // F-171: titolare, SCIA e visura camerale.
  await seminaDatiLegali(ctx);
  // F-221: strumenti di misura, tarature e verifiche (uno in scadenza, uno fuori tolleranza).
  await seminaStrumenti(ctx);
  // F-228: riesame periodico del piano firmato, con il prossimo in scadenza.
  await seminaRiesame(ctx);
  // F-223: scongelamento, mantenimento a caldo ed esposizione, trasporto (a evento, senza limiti).
  await seminaEventi(ctx);
}
