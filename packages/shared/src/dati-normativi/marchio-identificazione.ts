/**
 * Marchio di identificazione dei prodotti di origine animale (F-335): paese, numero di
 * riconoscimento dello stabilimento e sigla dell'Unione in un ovale. Il programma lo stampa con i
 * dati inseriti dall'operatore: quando serve lo stabilisce chi etichetta.
 * Fonte: Reg. (CE) n. 853/2004, Allegato II, sezione I, parte B, punti 6-8 (testo consolidato);
 * docs/ricerche/F-335-modelli-etichetta.md
 */

/** Codici a due lettere degli Stati membri fissati dal punto 6. */
export const PAESI_MARCHIO = [
  'IT',
  'AT',
  'BE',
  'BG',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'HU',
  'IE',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
] as const;
export type PaeseMarchio = (typeof PAESI_MARCHIO)[number];

/** Sigla dell'Unione europea in italiano (punto 8). */
export const SIGLA_UNIONE = 'UE';
