/**
 * Coefficienti di conversione per il calcolo dell'energia: Allegato XIV del Reg. (UE)
 * n. 1169/2011 (art. 31 par. 1). Dato di legge. Salatrim, alcol, acidi organici ed eritritolo
 * non sono tra i nutrienti delle materie prime (F-301) e quindi non entrano nel calcolo.
 * Fonte: docs/ricerche/F-302-calcolo-nutrizionale.md
 */
export const COEFFICIENTI_ENERGIA = {
  /** Carboidrati esclusi i polioli (All. I punto 8: i carboidrati comprendono i polioli). */
  carboidratiSenzaPolioli: { kj: 17, kcal: 4 },
  polioli: { kj: 10, kcal: 2.4 },
  proteine: { kj: 17, kcal: 4 },
  grassi: { kj: 37, kcal: 9 },
  fibre: { kj: 8, kcal: 2 },
} as const;
