/**
 * Banca dati degli ingredienti (F-313, corsia B; F-293): valori nutrizionali di riferimento da
 * due fonti pubbliche, ognuna con citazione obbligatoria della fonte e della versione:
 * la Banca dati svizzera dei valori nutritivi V 7.1 (USAV, nomi in italiano; opendata.swiss «Open
 * use. Must provide the source») e Ciqual 2025 (ANSES, nomi in francese e inglese; Licence
 * Ouverte / Etalab 2.0). I valori si propongono nella scheda della materia prima: l'operatore li
 * controlla e li salva (art. 31 par. 4 lett. c Reg. UE 1169/2011, «dati generalmente stabiliti e
 * accettati»).
 * Fonti: docs/ricerche/F-313-banca-dati-ingredienti.md, docs/ricerche/F-293-banche-dati-nutrizionali.md
 */
import { z } from 'zod';
import { CODICI_NUTRIENTI, type CodiceNutriente } from './dati-normativi/nutrienti-ue.js';
import { RIFERIMENTI_NUTRIENTI, type Nutrienti } from './materie-prime.js';

/** Citazione richiesta dalla documentazione Ciqual 2025 (§1) e versione dei dati. */
export const FONTE_CIQUAL = {
  citazione: 'Anses. 2025. Table de composition nutritionnelle des aliments Ciqual',
  versione: 'Ciqual 2025 (03/11/2025)',
  doi: 'https://doi.org/10.57745/RDMHWY',
  licenza: 'Licence Ouverte / Open Licence 2.0 (Etalab)',
} as const;

/**
 * Fonte da indicare per la banca dati svizzera: autore, titolo e collegamento (condizioni d'uso
 * di opendata.swiss) più la versione dei dati.
 */
export const FONTE_USAV = {
  autore: 'Ufficio federale della sicurezza alimentare e di veterinaria (USAV)',
  titolo: 'Banca dati svizzera dei valori nutritivi',
  versione: 'V 7.1 (01.07.2026)',
  link: 'https://naehrwertdaten.ch/it/',
} as const;

/** Banche dati consultate, in ordine di precedenza nei risultati (prima i nomi in italiano). */
export const FONTI_BANCA_DATI = ['usav', 'ciqual'] as const;
export type FonteBancaDati = (typeof FONTI_BANCA_DATI)[number];

/** Nota del valore pubblicato: «traces» o «< x» (limite). */
export const NOTE_VALORE_CIQUAL = ['tracce', 'minore'] as const;
export type NotaValoreCiqual = (typeof NOTE_VALORE_CIQUAL)[number];

const schemaValoreCiqual = z.object({
  valore: z.number(),
  nota: z.enum(NOTE_VALORE_CIQUAL).nullable(),
});
export type ValoreCiqual = z.infer<typeof schemaValoreCiqual>;

export const schemaAlimentoBancaDati = z.object({
  fonte: z.enum(FONTI_BANCA_DATI),
  /** Codice dell'alimento nella sua banca dati (ID svizzero o `alim_code` Ciqual). */
  codice: z.string(),
  /** Nome pubblicato: italiano (USAV) o francese (Ciqual). */
  nome: z.string(),
  /** Sinonimi (USAV) o nome inglese (Ciqual). */
  altroNome: z.string().nullable(),
  /** Categoria pubblicata (solo USAV). */
  categoria: z.string().nullable(),
  /** Quantità a cui si riferiscono i valori. */
  riferimento: z.enum(RIFERIMENTI_NUTRIENTI),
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
export const fonteNutrientiUsav = (codice: string) =>
  `${FONTE_USAV.autore}, ${FONTE_USAV.titolo} ${FONTE_USAV.versione}, ID ${codice}, ${FONTE_USAV.link}`;
export const fonteNutrientiBancaDati = (a: Pick<AlimentoBancaDati, 'fonte' | 'codice'>) =>
  a.fonte === 'usav' ? fonteNutrientiUsav(a.codice) : fonteNutrientiCiqual(a.codice);

/** Aggiunta alla «fonte dei valori» quando l'utente cambia un valore ripreso dalla banca dati. */
export const MARCA_VALORI_MODIFICATI = ' — valori modificati';

/**
 * F-294: se la fonte è una citazione scritta dalla banca dati, la stessa fonte con l'indicazione
 * che i valori sono stati modificati (una volta sola); ogni altra fonte resta com'è.
 */
export function fonteConValoriModificati(fonte: string): string {
  const daBancaDati =
    fonte.startsWith(FONTE_USAV.autore) || fonte.startsWith(FONTE_CIQUAL.citazione);
  return daBancaDati && !fonte.includes(MARCA_VALORI_MODIFICATI.trim())
    ? fonte.trimEnd() + MARCA_VALORI_MODIFICATI
    : fonte;
}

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
