/**
 * Regole di arrotondamento dei valori della dichiarazione nutrizionale (per 100 g o 100 ml).
 * ESEMPIO – fonte: docs/ricerche/F-302-calcolo-nutrizionale.md (Ministero della Salute, «Linee
 * guida sulle tolleranze analitiche applicabili in fase di controllo ufficiale», 16/06/2016,
 * Tabella 1, recepisce il documento di orientamento della Commissione europea del 2012).
 * Linee guida, non norma: **da validare** da un professionista prima dell'uso in etichetta.
 * Arrotondamento al valore più vicino, la metà verso l'alto (esempio 11,5–12,4 g → 12 g).
 */
import type { CodiceNutriente } from './nutrienti-ue.js';

export interface FasciaArrotondamento {
  /** La fascia vale per valori maggiori o uguali a `da` (la prima che corrisponde vince). */
  da: number;
  /** Decimali a cui arrotondare. */
  decimali: number;
}

export interface RegolaArrotondamento {
  fasce: readonly FasciaArrotondamento[];
  /**
   * Valori minori o uguali a questa soglia si possono dichiarare come «0 g» o «< soglia»
   * (`sottoSogliaTesto`); `null` = nessuna soglia (energia).
   */
  soglia: number | null;
  /** Valore mostrato con «<» sotto la soglia (es. 0,5 per «< 0,5 g»). */
  sottoSogliaTesto: number | null;
}

const MACRO: RegolaArrotondamento = {
  fasce: [
    { da: 10, decimali: 0 },
    { da: 0, decimali: 1 },
  ],
  soglia: 0.5,
  sottoSogliaTesto: 0.5,
};
const ACIDI_GRASSI: RegolaArrotondamento = {
  fasce: [
    { da: 10, decimali: 0 },
    { da: 0, decimali: 1 },
  ],
  soglia: 0.1,
  sottoSogliaTesto: 0.1,
};
const SALE: RegolaArrotondamento = {
  fasce: [
    { da: 1, decimali: 1 },
    { da: 0, decimali: 2 },
  ],
  soglia: 0.0125,
  sottoSogliaTesto: 0.01,
};
const ENERGIA: RegolaArrotondamento = {
  fasce: [{ da: 0, decimali: 0 }],
  soglia: null,
  sottoSogliaTesto: null,
};

export const REGOLE_ARROTONDAMENTO: Readonly<Record<CodiceNutriente, RegolaArrotondamento>> = {
  energia_kj: ENERGIA,
  energia_kcal: ENERGIA,
  grassi: MACRO,
  grassi_saturi: ACIDI_GRASSI,
  grassi_monoinsaturi: ACIDI_GRASSI,
  grassi_polinsaturi: ACIDI_GRASSI,
  carboidrati: MACRO,
  zuccheri: MACRO,
  polioli: MACRO,
  amido: MACRO,
  fibre: MACRO,
  proteine: MACRO,
  sale: SALE,
};
