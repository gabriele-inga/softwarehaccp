/**
 * Banca dati degli ingredienti (F-313, corsia B): valori nutrizionali di riferimento da Ciqual
 * 2025 (ANSES), Licence Ouverte / Etalab 2.0, con citazione obbligatoria della fonte e della
 * versione. I valori si propongono nella scheda della materia prima: l'operatore li controlla e li
 * salva (art. 31 par. 4 lett. c Reg. UE 1169/2011, «dati generalmente stabiliti e accettati»).
 * Fonte: docs/ricerche/F-313-banca-dati-ingredienti.md
 */
import { z } from 'zod';
import { CODICI_NUTRIENTI, type CodiceNutriente } from './dati-normativi/nutrienti-ue.js';
import type { Nutrienti } from './materie-prime.js';

/** Citazione richiesta dalla documentazione Ciqual 2025 (§1) e versione dei dati. */
export const FONTE_CIQUAL = {
  citazione: 'Anses. 2025. Table de composition nutritionnelle des aliments Ciqual',
  versione: 'Ciqual 2025 (03/11/2025)',
  doi: 'https://doi.org/10.57745/RDMHWY',
  licenza: 'Licence Ouverte / Open Licence 2.0 (Etalab)',
} as const;

/** Nota del valore pubblicato: «traces» o «< x» (limite). */
export const NOTE_VALORE_CIQUAL = ['tracce', 'minore'] as const;
export type NotaValoreCiqual = (typeof NOTE_VALORE_CIQUAL)[number];

const schemaValoreCiqual = z.object({
  valore: z.number(),
  nota: z.enum(NOTE_VALORE_CIQUAL).nullable(),
});
export type ValoreCiqual = z.infer<typeof schemaValoreCiqual>;

export const schemaAlimentoBancaDati = z.object({
  codice: z.string(),
  nomeFr: z.string(),
  nomeEn: z.string(),
  /** Nutrienti pubblicati; quelli assenti non sono noti (mai zero). */
  valori: z.partialRecord(z.enum(CODICI_NUTRIENTI), schemaValoreCiqual),
});
export type AlimentoBancaDati = z.infer<typeof schemaAlimentoBancaDati>;

export const schemaRicercaBancaDati = z
  .object({
    alimenti: z.array(schemaAlimentoBancaDati),
    /** Ci sono altri risultati oltre a quelli restituiti. */
    altri: z.boolean(),
  })
  .meta({ id: 'RicercaBancaDati' });
export type RicercaBancaDati = z.infer<typeof schemaRicercaBancaDati>;

/** Limiti tecnici della ricerca (non normativi). */
export const RICERCA_BANCA_DATI = { min: 2, max: 80, risultati: 30 } as const;

/** Testo per il campo «fonte dei nutrienti» della scheda (max 200 caratteri). */
export const fonteNutrientiCiqual = (codice: string) =>
  `${FONTE_CIQUAL.citazione} (${FONTE_CIQUAL.versione}, codice ${codice}), ${FONTE_CIQUAL.doi}`;

/**
 * Valori per la scheda: «traces» → 0 e «< x» → x (limite superiore, scelta prudente); i
 * nutrienti non pubblicati restano non indicati. `convertiti` elenca i valori così trattati,
 * da mostrare all'utente.
 */
export function nutrientiDaBancaDati(a: AlimentoBancaDati): {
  nutrienti: Nutrienti;
  convertiti: CodiceNutriente[];
} {
  const nutrienti: Nutrienti = {};
  const convertiti: CodiceNutriente[] = [];
  for (const c of CODICI_NUTRIENTI) {
    const v = a.valori[c];
    if (!v) continue;
    nutrienti[c] = v.nota === 'tracce' ? 0 : v.valore;
    if (v.nota) convertiti.push(c);
  }
  return { nutrienti, convertiti };
}

/** Testo confrontabile: minuscolo, senza accenti né punteggiatura. */
export const testoRicerca = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
