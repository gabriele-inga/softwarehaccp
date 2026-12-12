/**
 * Dati demo dei moduli della corsia A (Percorso 6, vedi CLAUDE.md "Lavoro in parallelo").
 * Ogni modulo ha il suo file `demo/dati/<modulo>.ts` con `export async function semina…(ctx)`
 * e si aggiunge qui sotto, in ordine di dipendenza. Questo file lo modifica solo la corsia A.
 */
import type { ContestoDemo } from './base.js';
import { seminaDatiLegali } from './dati-legali.js';
import { seminaManuali } from './manuali.js';
import { seminaPulizie } from './pulizie.js';
import { seminaScorte } from './scorte.js';

export async function seminaCorsiaA(ctx: ContestoDemo): Promise<void> {
  // F-174: manuale HACCP della sede, approvato con firma.
  await seminaManuali(ctx);
  // F-173: storico di pulizie e sanificazioni per addetto.
  await seminaPulizie(ctx);

  // F-171: titolare, SCIA e visura camerale.
  await seminaDatiLegali(ctx);

  // F-241: durata delle materie prime e scorta minima della sede.
  await seminaScorte(ctx);
}
