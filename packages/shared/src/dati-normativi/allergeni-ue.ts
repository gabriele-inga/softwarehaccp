/**
 * Sostanze o prodotti che provocano allergie o intolleranze: i 14 punti dell'Allegato II del
 * Reg. (UE) n. 1169/2011 (testo consolidato 01.01.2018). Elenco di legge, non valori di esempio:
 * se la Commissione lo aggiorna (art. 21 par. 2) si aggiorna questo file.
 * Fonte: docs/ricerche/F-301-allergeni-nutrienti.md
 */

export const CODICI_ALLERGENI = [
  'glutine',
  'crostacei',
  'uova',
  'pesce',
  'arachidi',
  'soia',
  'latte',
  'frutta_guscio',
  'sedano',
  'senape',
  'sesamo',
  'solfiti',
  'lupini',
  'molluschi',
] as const;
export type CodiceAllergene = (typeof CODICI_ALLERGENI)[number];

export interface AllergeneUe {
  codice: CodiceAllergene;
  /** Punto dell'Allegato II. */
  punto: number;
  /** Denominazione breve per l'interfaccia e le etichette. */
  nome: string;
  /** Testo del punto (eccezioni comprese, in forma abbreviata dove indicato). */
  testo: string;
}

const FONTE = 'Reg. (UE) n. 1169/2011, Allegato II';
export const FONTE_ALLERGENI = FONTE;

export const ALLERGENI_UE: readonly AllergeneUe[] = [
  {
    codice: 'glutine',
    punto: 1,
    nome: 'Cereali contenenti glutine',
    testo:
      'Cereali contenenti glutine, vale a dire: grano (tra cui farro e grano khorasan), segale, orzo, avena o i loro ceppi ibridati e prodotti derivati, tranne: a) sciroppi di glucosio a base di grano, incluso destrosio; b) maltodestrine a base di grano; c) sciroppi di glucosio a base di orzo; d) cereali utilizzati per la fabbricazione di distillati alcolici, incluso l’alcol etilico di origine agricola.',
  },
  {
    codice: 'crostacei',
    punto: 2,
    nome: 'Crostacei',
    testo: 'Crostacei e prodotti a base di crostacei.',
  },
  { codice: 'uova', punto: 3, nome: 'Uova', testo: 'Uova e prodotti a base di uova.' },
  {
    codice: 'pesce',
    punto: 4,
    nome: 'Pesce',
    testo:
      'Pesce e prodotti della pesca, tranne: a) gelatina di pesce utilizzata come supporto per preparati di vitamine o carotenoidi; b) gelatina o colla di pesce utilizzata come chiarificante nella birra e nel vino.',
  },
  {
    codice: 'arachidi',
    punto: 5,
    nome: 'Arachidi',
    testo: 'Arachidi e prodotti a base di arachidi.',
  },
  {
    codice: 'soia',
    punto: 6,
    nome: 'Soia',
    testo:
      'Soia e prodotti a base di soia, tranne: a) olio e grasso di soia raffinato; b) tocoferoli misti naturali (E306), tocoferolo D-alfa naturale, tocoferolo acetato D-alfa naturale, tocoferolo succinato D-alfa naturale a base di soia; c) oli vegetali derivati da fitosteroli e fitosteroli esteri a base di soia; d) estere di stanolo vegetale prodotto da steroli di olio vegetale a base di soia.',
  },
  {
    codice: 'latte',
    punto: 7,
    nome: 'Latte',
    testo:
      'Latte e prodotti a base di latte (incluso lattosio), tranne: a) siero di latte utilizzato per la fabbricazione di distillati alcolici, incluso l’alcol etilico di origine agricola; b) lattitolo.',
  },
  {
    codice: 'frutta_guscio',
    punto: 8,
    nome: 'Frutta a guscio',
    testo:
      'Frutta a guscio, vale a dire: mandorle, nocciole, noci, noci di acagiù, noci di pecan, noci del Brasile, pistacchi, noci macadamia o noci del Queensland, e i loro prodotti, tranne per la frutta a guscio utilizzata per la fabbricazione di distillati alcolici, incluso l’alcol etilico di origine agricola.',
  },
  { codice: 'sedano', punto: 9, nome: 'Sedano', testo: 'Sedano e prodotti a base di sedano.' },
  { codice: 'senape', punto: 10, nome: 'Senape', testo: 'Senape e prodotti a base di senape.' },
  {
    codice: 'sesamo',
    punto: 11,
    nome: 'Semi di sesamo',
    testo: 'Semi di sesamo e prodotti a base di semi di sesamo.',
  },
  {
    codice: 'solfiti',
    punto: 12,
    nome: 'Anidride solforosa e solfiti',
    testo:
      'Anidride solforosa e solfiti in concentrazioni superiori a 10 mg/kg o 10 mg/litro in termini di SO2 totale da calcolarsi per i prodotti così come proposti pronti al consumo o ricostituiti conformemente alle istruzioni dei fabbricanti.',
  },
  { codice: 'lupini', punto: 13, nome: 'Lupini', testo: 'Lupini e prodotti a base di lupini.' },
  {
    codice: 'molluschi',
    punto: 14,
    nome: 'Molluschi',
    testo: 'Molluschi e prodotti a base di molluschi.',
  },
];
