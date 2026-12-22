/**
 * F-404 (collaudo B-27): il passo dell'avvio guidato sta nell'indirizzo (`?passo=2`), così
 * «Indietro» del browser torna al passo prima invece di uscire dalla procedura.
 */
export const PASSI_AVVIO = [1, 2, 3, 4] as const;
export type PassoAvvio = (typeof PASSI_AVVIO)[number];

export interface RicercaAvvio {
  passo?: PassoAvvio;
}

export function ricercaAvvio(r: Record<string, unknown>): RicercaAvvio {
  const v = Number(r['passo']);
  return (PASSI_AVVIO as readonly number[]).includes(v) ? { passo: v as PassoAvvio } : {};
}
