/**
 * Dati demo dei moduli della corsia A (Percorso 6, vedi CLAUDE.md "Lavoro in parallelo").
 * Ogni modulo ha il suo file `demo/dati/<modulo>.ts` con `export async function semina…(ctx)`
 * e si aggiunge qui sotto, in ordine di dipendenza. Questo file lo modifica solo la corsia A.
 */
import type { ContestoDemo } from './base.js';

export async function seminaCorsiaA(ctx: ContestoDemo): Promise<void> {
  void ctx;
}
