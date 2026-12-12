/**
 * Elementi della dichiarazione nutrizionale: obbligatori (art. 30 par. 1) e facoltativi
 * (art. 30 par. 2, vitamine e sali minerali esclusi per ora) del Reg. (UE) n. 1169/2011, con le
 * unità e l'ordine di presentazione dell'Allegato XV. Valori espressi per 100 g o 100 ml
 * (art. 32 par. 2). Elenco di legge, non valori di esempio.
 * Fonte: docs/ricerche/F-301-allergeni-nutrienti.md
 */

export const CODICI_NUTRIENTI = [
  'energia_kj',
  'energia_kcal',
  'grassi',
  'grassi_saturi',
  'grassi_monoinsaturi',
  'grassi_polinsaturi',
  'carboidrati',
  'zuccheri',
  'polioli',
  'amido',
  'fibre',
  'proteine',
  'sale',
] as const;
export type CodiceNutriente = (typeof CODICI_NUTRIENTI)[number];

export interface NutrienteUe {
  codice: CodiceNutriente;
  /** Denominazione dell'Allegato XV. */
  nome: string;
  unita: 'kJ' | 'kcal' | 'g';
  /** Art. 30 par. 1 (dichiarazione obbligatoria). */
  obbligatorio: boolean;
  /** Voce "di cui" (rientrata sotto la precedente di livello 0). */
  diCui: boolean;
}

export const FONTE_NUTRIENTI = 'Reg. (UE) n. 1169/2011, art. 30 e Allegato XV';

/** In ordine di presentazione (Allegato XV). */
export const NUTRIENTI_UE: readonly NutrienteUe[] = [
  { codice: 'energia_kj', nome: 'Energia', unita: 'kJ', obbligatorio: true, diCui: false },
  { codice: 'energia_kcal', nome: 'Energia', unita: 'kcal', obbligatorio: true, diCui: false },
  { codice: 'grassi', nome: 'Grassi', unita: 'g', obbligatorio: true, diCui: false },
  {
    codice: 'grassi_saturi',
    nome: 'Acidi grassi saturi',
    unita: 'g',
    obbligatorio: true,
    diCui: true,
  },
  {
    codice: 'grassi_monoinsaturi',
    nome: 'Acidi grassi monoinsaturi',
    unita: 'g',
    obbligatorio: false,
    diCui: true,
  },
  {
    codice: 'grassi_polinsaturi',
    nome: 'Acidi grassi polinsaturi',
    unita: 'g',
    obbligatorio: false,
    diCui: true,
  },
  { codice: 'carboidrati', nome: 'Carboidrati', unita: 'g', obbligatorio: true, diCui: false },
  { codice: 'zuccheri', nome: 'Zuccheri', unita: 'g', obbligatorio: true, diCui: true },
  { codice: 'polioli', nome: 'Polioli', unita: 'g', obbligatorio: false, diCui: true },
  { codice: 'amido', nome: 'Amido', unita: 'g', obbligatorio: false, diCui: true },
  { codice: 'fibre', nome: 'Fibre', unita: 'g', obbligatorio: false, diCui: false },
  { codice: 'proteine', nome: 'Proteine', unita: 'g', obbligatorio: true, diCui: false },
  { codice: 'sale', nome: 'Sale', unita: 'g', obbligatorio: true, diCui: false },
];

/** Nutrienti della dichiarazione obbligatoria (art. 30 par. 1). */
export const NUTRIENTI_OBBLIGATORI: readonly CodiceNutriente[] = NUTRIENTI_UE.filter(
  (n) => n.obbligatorio,
).map((n) => n.codice);

/**
 * Basi ammesse per i valori dichiarati (art. 31 par. 4): analisi del fabbricante, calcolo dai
 * valori medi degli ingredienti, calcolo da dati generalmente stabiliti e accettati.
 */
export const BASI_DATO_NUTRIZIONALE = ['analisi', 'calcolo_ingredienti', 'dati_generali'] as const;
export type BaseDatoNutrizionale = (typeof BASI_DATO_NUTRIZIONALE)[number];
