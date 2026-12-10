/**
 * Schede delle materie prime (F-301, corsia B): nutrienti per 100 g/ml, allergeni e tracce,
 * costo d'acquisto, peso unitario e densità. Estende l'anagrafica di F-139 (corsia A) con una
 * tabella propria. Nessun valore precaricato: i dati li inserisce l'azienda (scheda tecnica del
 * fornitore, analisi, banche dati). Elenchi di legge in `dati-normativi/`.
 */
import { z } from 'zod';
import {
  ALLERGENI_UE,
  CODICI_ALLERGENI,
  type CodiceAllergene,
} from './dati-normativi/allergeni-ue.js';
import {
  BASI_DATO_NUTRIZIONALE,
  CODICI_NUTRIENTI,
  NUTRIENTI_OBBLIGATORI,
  type CodiceNutriente,
} from './dati-normativi/nutrienti-ue.js';

export * from './dati-normativi/allergeni-ue.js';
export * from './dati-normativi/nutrienti-ue.js';

export const RIFERIMENTI_NUTRIENTI = ['100g', '100ml'] as const;
export type RiferimentoNutrienti = (typeof RIFERIMENTI_NUTRIENTI)[number];

/** Unità a cui si riferisce il costo d'acquisto. */
export const UNITA_COSTO = ['kg', 'l', 'pz'] as const;
export type UnitaCosto = (typeof UNITA_COSTO)[number];

/** Quantità per 100 g/ml: un valore non negativo, al più 1000 (le kJ arrivano a ~3700). */
const valoreNutriente = z.number().nonnegative().max(10_000);

/** Mappa codice → valore; i codici assenti sono "non indicati". */
export const schemaNutrienti = z.partialRecord(z.enum(CODICI_NUTRIENTI), valoreNutriente);
export type Nutrienti = z.infer<typeof schemaNutrienti>;

const elencoAllergeni = z
  .array(z.enum(CODICI_ALLERGENI))
  .max(CODICI_ALLERGENI.length)
  .refine((a) => new Set(a).size === a.length, { error: 'Allergene ripetuto' });

export const schemaDatiSchedaMateria = z.object({
  nutrienti: schemaNutrienti.optional(),
  riferimentoNutrienti: z.enum(RIFERIMENTI_NUTRIENTI).optional(),
  /** Art. 31 par. 4 del Reg. 1169/2011. */
  baseNutrienti: z.enum(BASI_DATO_NUTRIZIONALE).nullable().optional(),
  fonteNutrienti: z.string().trim().max(200).nullable().optional(),
  /** `null` = non indicato (dato mancante), `[]` = dichiarato senza allergeni. */
  allergeni: elencoAllergeni.nullable().optional(),
  /** Informazione volontaria (art. 36): stessa codifica degli allergeni. */
  tracce: elencoAllergeni.nullable().optional(),
  fonteAllergeni: z.string().trim().max(200).nullable().optional(),
  costoAcquisto: z.number().nonnegative().max(1_000_000).nullable().optional(),
  costoUnita: z.enum(UNITA_COSTO).nullable().optional(),
  costoAggiornatoIl: z.iso.date().nullable().optional(),
  /** Grammi per pezzo (conversione `pz` → peso nel calcolo nutrizionale). */
  pesoUnitarioG: z.number().positive().max(1_000_000).nullable().optional(),
  /** Grammi per millilitro (conversione `ml`/`l` → peso). */
  densitaGMl: z.number().positive().max(30).nullable().optional(),
});
export type DatiSchedaMateria = z.input<typeof schemaDatiSchedaMateria>;

export const MANCANZE_SCHEDA = ['allergeni', 'nutrienti', 'costo'] as const;
export type MancanzaScheda = (typeof MANCANZE_SCHEDA)[number];

export const schemaSchedaMateria = z
  .object({
    materiaPrimaId: z.uuid(),
    nome: z.string(),
    unita: z.string().nullable(),
    attiva: z.boolean(),
    nutrienti: schemaNutrienti,
    riferimentoNutrienti: z.enum(RIFERIMENTI_NUTRIENTI),
    baseNutrienti: z.enum(BASI_DATO_NUTRIZIONALE).nullable(),
    fonteNutrienti: z.string().nullable(),
    allergeni: z.array(z.enum(CODICI_ALLERGENI)).nullable(),
    tracce: z.array(z.enum(CODICI_ALLERGENI)).nullable(),
    fonteAllergeni: z.string().nullable(),
    costoAcquisto: z.number().nullable(),
    costoUnita: z.enum(UNITA_COSTO).nullable(),
    costoAggiornatoIl: z.string().nullable(),
    pesoUnitarioG: z.number().nullable(),
    densitaGMl: z.number().nullable(),
    aggiornatoIl: z.string().nullable(),
    /** Dati mancanti da segnalare (avvisi, non blocchi). */
    mancanze: z.array(z.enum(MANCANZE_SCHEDA)),
    /** Nutrienti obbligatori (art. 30 par. 1) non indicati. */
    nutrientiMancanti: z.array(z.enum(CODICI_NUTRIENTI)),
  })
  .meta({ id: 'SchedaMateria' });
export type SchedaMateria = z.infer<typeof schemaSchedaMateria>;
export const schemaElencoSchedeMaterie = z.object({ schede: z.array(schemaSchedaMateria) });

/** Nutrienti obbligatori (art. 30 par. 1) assenti dalla mappa. */
export function nutrientiMancanti(n: Nutrienti): CodiceNutriente[] {
  return NUTRIENTI_OBBLIGATORI.filter((c) => n[c] === undefined);
}

/** Dati mancanti di una scheda: allergeni non indicati, nutrienti obbligatori, costo. */
export function mancanzeScheda(s: {
  nutrienti: Nutrienti;
  allergeni: readonly CodiceAllergene[] | null;
  costoAcquisto: number | null;
  costoUnita: string | null;
}): MancanzaScheda[] {
  const m: MancanzaScheda[] = [];
  if (s.allergeni === null) m.push('allergeni');
  if (nutrientiMancanti(s.nutrienti).length > 0) m.push('nutrienti');
  if (s.costoAcquisto === null || s.costoUnita === null) m.push('costo');
  return m;
}

/**
 * Tracce che sono già tra gli allergeni dichiarati (incoerenza da segnalare: un allergene
 * presente come ingrediente non è una "traccia").
 */
export function tracceDoppie(
  allergeni: readonly CodiceAllergene[] | null,
  tracce: readonly CodiceAllergene[] | null,
): CodiceAllergene[] {
  if (!allergeni || !tracce) return [];
  return tracce.filter((t) => allergeni.includes(t));
}

/** Allergeni in ordine di Allegato II (per mostrarli sempre nello stesso ordine). */
export function ordinaAllergeni(codici: readonly CodiceAllergene[]): CodiceAllergene[] {
  const ordine = new Map(ALLERGENI_UE.map((a) => [a.codice, a.punto]));
  return [...new Set(codici)].sort((a, b) => (ordine.get(a) ?? 0) - (ordine.get(b) ?? 0));
}
