/**
 * Paesi di vendita dell'etichetta oltre all'Unione europea (F-337): Regno Unito e Svizzera.
 *
 * - Regno Unito: Reg. (UE) 1169/2011 come vigente nel Regno Unito, art. 8 par. 1 (se l'operatore
 *   non è stabilito nelle isole britanniche, nome e indirizzo dell'importatore) e art. 15 (inglese).
 *   In Irlanda del Nord valgono le regole dell'Unione: si usa l'etichetta UE.
 * - Svizzera: ordinanza del DFI sulle informazioni sulle derrate alimentari (OID, RS 817.022.16),
 *   versione del 01/07/2025, testi ufficiali in italiano, tedesco e francese: art. 11 (contaminazioni
 *   involontarie), art. 15 (paese di produzione), art. 16 (origine degli ingredienti). Le diciture
 *   delle date dell'ordinanza sono le stesse dell'All. X del regolamento europeo.
 * Fonte: docs/ricerche/F-335-modelli-etichetta.md
 */
import type { LinguaEtichetta } from '../traduzioni-etichetta.js';
import type { CodiceAllergene } from './allergeni-ue.js';
import { PAESI_MARCHIO } from './marchio-identificazione.js';

export const MERCATI_VENDITA = ['ue', 'uk', 'ch'] as const;
export type MercatoVendita = (typeof MERCATI_VENDITA)[number];

/** Lingue ammesse per paese: in Svizzera basta una lingua ufficiale. */
export const LINGUE_MERCATO: Readonly<Record<MercatoVendita, readonly LinguaEtichetta[]>> = {
  ue: ['it', 'en', 'de', 'fr', 'es'],
  uk: ['en'],
  ch: ['it', 'de', 'fr'],
};

/**
 * Paesi di produzione selezionabili: Stati membri, paesi europei vicini e, per i prodotti
 * trasformati, l'Unione come regione più ampia (OID art. 15 c. 4). È un elenco di comodo: il
 * programma serve a chi produce in Europa.
 */
export const PAESI_PRODUZIONE = [
  ...PAESI_MARCHIO,
  'CH',
  'GB',
  'IS',
  'LI',
  'MC',
  'NO',
  'SM',
  'EU',
] as const;
export type PaeseProduzione = (typeof PAESI_PRODUZIONE)[number];

/** Formula d'uso comune per l'importatore: il regolamento non la fissa, da verificare. */
export const VOCE_IMPORTATORE_UK = 'Imported by:';

interface DicitureSvizzera {
  /** Dai titoli degli art. 15 e 16 OID nella lingua. */
  paeseProduzione: string;
  origineIngredienti: string;
  /** Sigla dell'Unione negli esempi dell'art. 15 c. 4. */
  unione: string;
}
export const DICITURE_SVIZZERA: Readonly<Record<'it' | 'de' | 'fr', DicitureSvizzera>> = {
  it: {
    paeseProduzione: 'Paese di produzione:',
    origineIngredienti: 'Origine degli ingredienti:',
    unione: 'UE',
  },
  de: {
    paeseProduzione: 'Produktionsland:',
    origineIngredienti: 'Herkunft der Zutaten:',
    unione: 'EU',
  },
  fr: {
    paeseProduzione: 'Pays de production :',
    origineIngredienti: 'Provenance des ingrédients :',
    unione: 'UE',
  },
};

/**
 * Quantità oltre le quali le contaminazioni involontarie vanno dichiarate (OID art. 11 c. 5), per
 * kg o litro di alimento pronto al consumo. Il programma le mostra a chi compila: la valutazione
 * è dell'operatore.
 */
export const LIMITI_CONTAMINAZIONE_SVIZZERA = {
  /** Anidride solforosa totale, mg. */
  solfitiMg: 10,
  /** Glutine, mg. */
  glutineMg: 200,
  /** Olio di arachidi completamente raffinato negli oli e grassi vegetali, g. */
  olioArachidiG: 10,
  /** Lattosio e tutti gli altri casi, g. */
  altriG: 1,
} as const;

/** Quote in massa dell'art. 16 OID oltre le quali può servire l'origine di un ingrediente. */
export const QUOTE_ORIGINE_SVIZZERA = { generale: 50, origineAnimale: 20 } as const;

/** Allergeni in una frase, senza quelli già presenti come ingredienti. */
export const contaminazioniDaDichiarare = (
  dichiarate: readonly CodiceAllergene[],
  presenti: readonly CodiceAllergene[],
): CodiceAllergene[] => [...new Set(dichiarate)].filter((a) => !presenti.includes(a));
