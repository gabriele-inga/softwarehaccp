/**
 * Bozza di etichetta per l'esportazione (F-310): allergeni, tabella nutrizionale, valori
 * giornalieri e arrotondamenti di Stati Uniti, Canada e Australia-Nuova Zelanda. Elenchi e
 * valori di legge con l'articolo accanto; da aggiornare se le norme cambiano.
 * Fonte: docs/ricerche/F-310-etichette-export.md
 */
import type { CodiceAllergene } from './allergeni-ue.js';
import type { CodiceNutriente } from './nutrienti-ue.js';

export const MERCATI_EXPORT = ['usa', 'canada', 'anz'] as const;
export type MercatoExport = (typeof MERCATI_EXPORT)[number];

/** Che cosa l'operatore deve precisare dove l'elenco UE è più generico. */
export const SPECIFICHE_ALLERGENE = [
  'frutta_guscio',
  'pesce',
  'crostacei',
  'molluschi',
  'cereale',
] as const;
export type SpecificaAllergene = (typeof SPECIFICHE_ALLERGENE)[number];

export interface AllergeneExport {
  /** Nome richiesto nella dichiarazione «Contains»; `null` = non previsto nel paese. */
  nome: string | null;
  /** Il nome UE è più generico di quello richiesto: va precisato (testo tra parentesi). */
  specifica?: SpecificaAllergene;
}

/**
 * Regola di arrotondamento: si applica la prima fascia la cui condizione vale per il valore.
 * `passo` = al multiplo più vicino (metà verso l'alto); `zero` = si dichiara 0; `testo` = si
 * dichiara la dicitura («less than 1 g»); `cifre` = cifre significative.
 */
export interface FasciaExport {
  /** Vale per valori minori di (`lt`) o fino a (`lte`) questa soglia; assente = sempre. */
  lt?: number;
  lte?: number;
  passo?: number;
  zero?: true;
  testo?: string;
  cifre?: number;
}

export type UnitaExport = 'g' | 'mg' | 'mcg' | 'kcal' | 'kj';

export interface RigaPannelloExport {
  nome: string;
  /** Nutriente del software da cui si ricava; `null` = il software non lo conosce. */
  da: CodiceNutriente | 'sodio' | null;
  unita: UnitaExport;
  regola: readonly FasciaExport[];
  /** Valore giornaliero di riferimento per la %DV, nella stessa unità; assente = nessuna %DV. */
  vd?: number;
  /** La %DV dipende da un nutriente che il software non conosce (es. saturi + trans). */
  vdDaCompletare?: true;
  rientro?: true;
}

export interface MercatoEtichetta {
  nome: string;
  /** Lingue obbligatorie delle indicazioni. */
  lingue: readonly ('en' | 'fr')[];
  titoloContiene: string;
  /** Maiuscola iniziale di ogni voce (Canada B.01.010.3(1)). */
  maiuscole: boolean;
  allergeni: Readonly<Record<CodiceAllergene, AllergeneExport>>;
  pannello: {
    titolo: string;
    /** Colonne: per porzione e, in ANZ, anche per 100 g. */
    per100g: boolean;
    /** Energia anche in kJ («kJ (Cal)», ANZ). */
    energiaKj: boolean;
    righe: readonly RigaPannelloExport[];
  };
  fonti: readonly string[];
}

/** Sodio (mg) dal sale (g): Reg. (UE) 1169/2011, All. I p. 11 (sale = sodio × 2,5). */
export const MG_SODIO_PER_G_SALE = 400;

// ── Stati Uniti: 21 CFR 101.9(c) ──
const USA_CALORIE: readonly FasciaExport[] = [
  { lt: 5, zero: true },
  { lte: 50, passo: 5 },
  { passo: 10 },
];
const USA_GRASSI: readonly FasciaExport[] = [
  { lt: 0.5, zero: true },
  { lt: 5, passo: 0.5 },
  { passo: 1 },
];
const USA_COLESTEROLO: readonly FasciaExport[] = [
  { lt: 2, zero: true },
  { lt: 5, testo: 'less than 5 mg' },
  { passo: 5 },
];
const USA_SODIO: readonly FasciaExport[] = [
  { lt: 5, zero: true },
  { lte: 140, passo: 5 },
  { passo: 10 },
];
const USA_GRAMMI: readonly FasciaExport[] = [
  { lt: 0.5, zero: true },
  { lt: 1, testo: 'less than 1 g' },
  { passo: 1 },
];
const USA_MINERALI: readonly FasciaExport[] = [{ passo: 1 }];

// ── Canada: tabella di B.01.401, colonna 4 ──
const CA_CALORIE: readonly FasciaExport[] = [
  { lt: 5, passo: 1 },
  { lte: 50, passo: 5 },
  { passo: 10 },
];
const CA_GRASSI: readonly FasciaExport[] = [
  { lt: 0.5, passo: 0.1 },
  { lte: 5, passo: 0.5 },
  { passo: 1 },
];
const CA_COLESTEROLO: readonly FasciaExport[] = [{ passo: 5 }];
const CA_SODIO: readonly FasciaExport[] = [
  { lt: 5, passo: 1 },
  { lte: 140, passo: 5 },
  { passo: 10 },
];
const CA_GRAMMI: readonly FasciaExport[] = [{ lt: 0.5, zero: true }, { passo: 1 }];
const CA_PROTEINE: readonly FasciaExport[] = [{ lt: 0.5, passo: 0.1 }, { passo: 1 }];
const CA_POTASSIO_CALCIO: readonly FasciaExport[] = [
  { lt: 5, zero: true },
  { lt: 50, passo: 10 },
  { lt: 250, passo: 25 },
  { passo: 50 },
];
const CA_FERRO: readonly FasciaExport[] = [
  { lt: 0.05, zero: true },
  { lt: 0.5, passo: 0.1 },
  { lt: 2.5, passo: 0.25 },
  { passo: 0.5 },
];

// ── ANZ: Standard 1.2.8—7(3), non più di 3 cifre significative ──
const ANZ: readonly FasciaExport[] = [{ cifre: 3 }];

const nonPrevisto: AllergeneExport = { nome: null };

export const MERCATI_ETICHETTA: Readonly<Record<MercatoExport, MercatoEtichetta>> = {
  usa: {
    nome: 'Stati Uniti',
    lingue: ['en'],
    titoloContiene: 'Contains',
    maiuscole: true,
    // 21 U.S.C. 321(qq) e 343(w)(2): specie per frutta a guscio, pesci e crostacei; solo il
    // grano (genere Triticum, FDA Q&A Ed. 5 C.9) tra i cereali con glutine.
    allergeni: {
      glutine: { nome: 'Wheat', specifica: 'cereale' },
      crostacei: { nome: 'Crustacean shellfish', specifica: 'crostacei' },
      uova: { nome: 'Egg' },
      pesce: { nome: 'Fish', specifica: 'pesce' },
      arachidi: { nome: 'Peanuts' },
      soia: { nome: 'Soybeans' },
      latte: { nome: 'Milk' },
      frutta_guscio: { nome: 'Tree nuts', specifica: 'frutta_guscio' },
      sedano: nonPrevisto,
      senape: nonPrevisto,
      sesamo: { nome: 'Sesame' },
      // 21 CFR 101.100(a)(4): da 10 ppm nell'elenco ingredienti, non nel «Contains».
      solfiti: nonPrevisto,
      lupini: nonPrevisto,
      molluschi: nonPrevisto,
    },
    pannello: {
      titolo: 'Nutrition Facts',
      per100g: false,
      energiaKj: false,
      righe: [
        { nome: 'Calories', da: 'energia_kcal', unita: 'kcal', regola: USA_CALORIE },
        { nome: 'Total Fat', da: 'grassi', unita: 'g', regola: USA_GRASSI, vd: 78 },
        {
          nome: 'Saturated Fat',
          da: 'grassi_saturi',
          unita: 'g',
          regola: USA_GRASSI,
          vd: 20,
          rientro: true,
        },
        { nome: 'Trans Fat', da: null, unita: 'g', regola: USA_GRASSI, rientro: true },
        { nome: 'Cholesterol', da: null, unita: 'mg', regola: USA_COLESTEROLO, vd: 300 },
        { nome: 'Sodium', da: 'sodio', unita: 'mg', regola: USA_SODIO, vd: 2300 },
        { nome: 'Total Carbohydrate', da: 'carboidrati', unita: 'g', regola: USA_GRAMMI, vd: 275 },
        {
          nome: 'Dietary Fiber',
          da: 'fibre',
          unita: 'g',
          regola: USA_GRAMMI,
          vd: 28,
          rientro: true,
        },
        { nome: 'Total Sugars', da: 'zuccheri', unita: 'g', regola: USA_GRAMMI, rientro: true },
        {
          nome: 'Includes Added Sugars',
          da: null,
          unita: 'g',
          regola: USA_GRAMMI,
          vd: 50,
          rientro: true,
        },
        { nome: 'Protein', da: 'proteine', unita: 'g', regola: USA_GRAMMI },
        { nome: 'Vitamin D', da: null, unita: 'mcg', regola: USA_MINERALI },
        { nome: 'Calcium', da: null, unita: 'mg', regola: USA_MINERALI },
        { nome: 'Iron', da: null, unita: 'mg', regola: USA_MINERALI },
        { nome: 'Potassium', da: null, unita: 'mg', regola: USA_MINERALI },
      ],
    },
    fonti: [
      '21 U.S.C. 321(qq), 343(w)',
      '21 CFR 101.9(c), (d)',
      '21 CFR 101.15(c)(1)',
      '21 CFR 101.100(a)(4)',
    ],
  },
  canada: {
    nome: 'Canada',
    lingue: ['en', 'fr'],
    titoloContiene: 'Contains',
    maiuscole: true,
    // B.01.010.1(1) e (6); nomi comuni di pesci, crostacei e molluschi dal documento CFIA.
    allergeni: {
      glutine: { nome: 'Wheat', specifica: 'cereale' },
      crostacei: { nome: 'Crustaceans', specifica: 'crostacei' },
      uova: { nome: 'Eggs' },
      pesce: { nome: 'Fish', specifica: 'pesce' },
      arachidi: { nome: 'Peanuts' },
      soia: { nome: 'Soy' },
      latte: { nome: 'Milk' },
      frutta_guscio: { nome: 'Tree nuts', specifica: 'frutta_guscio' },
      sedano: nonPrevisto,
      senape: { nome: 'Mustard' },
      sesamo: { nome: 'Sesame' },
      solfiti: { nome: 'Sulphites' },
      lupini: nonPrevisto,
      molluschi: { nome: 'Molluscs', specifica: 'molluschi' },
    },
    pannello: {
      titolo: 'Nutrition Facts / Valeur nutritive',
      per100g: false,
      energiaKj: false,
      righe: [
        { nome: 'Calories', da: 'energia_kcal', unita: 'kcal', regola: CA_CALORIE },
        { nome: 'Fat', da: 'grassi', unita: 'g', regola: CA_GRASSI, vd: 75 },
        {
          nome: 'Saturated',
          da: 'grassi_saturi',
          unita: 'g',
          regola: CA_GRASSI,
          rientro: true,
          vdDaCompletare: true,
        },
        { nome: '+ Trans', da: null, unita: 'g', regola: CA_GRASSI, rientro: true },
        { nome: 'Carbohydrate', da: 'carboidrati', unita: 'g', regola: CA_GRAMMI },
        { nome: 'Fibre', da: 'fibre', unita: 'g', regola: CA_GRAMMI, vd: 28, rientro: true },
        { nome: 'Sugars', da: 'zuccheri', unita: 'g', regola: CA_GRAMMI, vd: 100, rientro: true },
        { nome: 'Protein', da: 'proteine', unita: 'g', regola: CA_PROTEINE },
        { nome: 'Cholesterol', da: null, unita: 'mg', regola: CA_COLESTEROLO },
        { nome: 'Sodium', da: 'sodio', unita: 'mg', regola: CA_SODIO, vd: 2300 },
        { nome: 'Potassium', da: null, unita: 'mg', regola: CA_POTASSIO_CALCIO, vd: 3400 },
        { nome: 'Calcium', da: null, unita: 'mg', regola: CA_POTASSIO_CALCIO, vd: 1300 },
        { nome: 'Iron', da: null, unita: 'mg', regola: CA_FERRO, vd: 18 },
      ],
    },
    fonti: [
      'Food and Drug Regulations, B.01.010.1–B.01.010.3',
      'Food and Drug Regulations, B.01.012',
      'Food and Drug Regulations, B.01.401 e tabella',
      'Health Canada, Table of Daily Values',
    ],
  },
  anz: {
    nome: 'Australia e Nuova Zelanda',
    lingue: ['en'],
    titoloContiene: 'Contains',
    maiuscole: false,
    // Schedule 9, S9—3 (PEAL): wheat, barley, oats, rye (gluten) e le singole frutta a guscio.
    allergeni: {
      glutine: { nome: 'wheat', specifica: 'cereale' },
      crostacei: { nome: 'crustacean' },
      uova: { nome: 'egg' },
      pesce: { nome: 'fish' },
      arachidi: { nome: 'peanut' },
      soia: { nome: 'soy' },
      latte: { nome: 'milk' },
      frutta_guscio: { nome: 'tree nut', specifica: 'frutta_guscio' },
      sedano: nonPrevisto,
      senape: nonPrevisto,
      sesamo: { nome: 'sesame' },
      solfiti: { nome: 'sulphites' },
      lupini: { nome: 'lupin' },
      molluschi: { nome: 'mollusc' },
    },
    pannello: {
      titolo: 'NUTRITION INFORMATION',
      per100g: true,
      energiaKj: true,
      righe: [
        { nome: 'Energy', da: 'energia_kj', unita: 'kj', regola: ANZ },
        { nome: 'Protein', da: 'proteine', unita: 'g', regola: ANZ },
        { nome: 'Fat, total', da: 'grassi', unita: 'g', regola: ANZ },
        { nome: '– saturated', da: 'grassi_saturi', unita: 'g', regola: ANZ, rientro: true },
        { nome: 'Carbohydrate', da: 'carboidrati', unita: 'g', regola: ANZ },
        { nome: '– sugars', da: 'zuccheri', unita: 'g', regola: ANZ, rientro: true },
        { nome: 'Sodium', da: 'sodio', unita: 'mg', regola: ANZ },
      ],
    },
    fonti: [
      'Food Standards Code, Schedule 9 (S9—3)',
      'Food Standards Code, Standard 1.2.3—6, —7',
      'Food Standards Code, Standard 1.2.8 e Schedule 12',
      'Food Standards Code, Standard 1.2.1—24',
    ],
  },
};
