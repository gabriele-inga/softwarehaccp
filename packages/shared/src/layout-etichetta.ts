/**
 * Impaginazione dell'etichetta UE di prodotto (F-308, corsia B): l'azienda riordina i blocchi e
 * ingrandisce il carattere, ma non può nascondere indicazioni né scendere sotto il corpo del
 * formato (Reg. UE 1169/2011 art. 13 par. 1–3). Fonte: docs/ricerche/F-308-editor-etichette.md
 */
import { z } from 'zod';
import type { MercatoVendita } from './dati-normativi/mercati-etichetta.js';

/** Blocchi dell'etichetta nell'ordine standard (quello dei PDF di F-304/F-305). */
export const BLOCCHI_ETICHETTA = [
  'denominazione',
  'ingredienti',
  'contiene',
  'tracce',
  'nutrizione',
  'quantitaNetta',
  'prezzo',
  'data',
  'conservazione',
  'istruzioniUso',
  'lotto',
  'origine',
  'operatore',
  'stabilimento',
  'marchio',
  'codice',
] as const;
export type BloccoEtichetta = (typeof BLOCCHI_ETICHETTA)[number];

/** Corpo del carattere in % di quello del formato: si può solo ingrandire (limite tecnico 200). */
export const SCALE_ETICHETTA = [100, 110, 125, 150, 175, 200] as const;
export const SCALA_MIN_ETICHETTA = 100;
export const SCALA_MAX_ETICHETTA = 200;

export const schemaDatiLayoutEtichetta = z.object({
  ordine: z.array(z.enum(BLOCCHI_ETICHETTA)).max(BLOCCHI_ETICHETTA.length),
  scala: z.number().int().min(SCALA_MIN_ETICHETTA).max(SCALA_MAX_ETICHETTA),
});
export type DatiLayoutEtichetta = z.input<typeof schemaDatiLayoutEtichetta>;

export const schemaLayoutEtichetta = z
  .object({
    ordine: z.array(z.enum(BLOCCHI_ETICHETTA)),
    scala: z.number().int(),
    /** Vero se è l'impaginazione standard (nessuna salvata). */
    standard: z.boolean(),
  })
  .meta({ id: 'LayoutEtichetta' });
export type LayoutEtichetta = z.infer<typeof schemaLayoutEtichetta>;

export const LAYOUT_STANDARD: LayoutEtichetta = {
  ordine: [...BLOCCHI_ETICHETTA],
  scala: SCALA_MIN_ETICHETTA,
  standard: true,
};

/**
 * Ordine completo: blocchi noti senza doppioni, poi i mancanti nell'ordine standard. Nessun
 * blocco può sparire (art. 13 par. 1).
 */
export function ordineCompleto(ordine: readonly string[] | null): BloccoEtichetta[] {
  const noti = new Set<string>(BLOCCHI_ETICHETTA);
  const visti = new Set<BloccoEtichetta>();
  for (const b of ordine ?? []) if (noti.has(b)) visti.add(b as BloccoEtichetta);
  for (const b of BLOCCHI_ETICHETTA) visti.add(b);
  return [...visti];
}

/**
 * Ordine di stampa per il paese di vendita (F-337): in Svizzera «può contenere …» va subito dopo
 * l'elenco degli ingredienti, qualunque sia l'impaginazione dell'azienda (OID art. 11 c. 8).
 */
export function ordineDiStampa(
  ordine: readonly string[] | null,
  mercato: MercatoVendita = 'ue',
): BloccoEtichetta[] {
  const o = ordineCompleto(ordine);
  if (mercato !== 'ch') return o;
  return o
    .filter((b) => b !== 'contiene' && b !== 'tracce')
    .flatMap((b) => (b === 'ingredienti' ? [b, 'contiene', 'tracce'] : [b]));
}

/** Corpo del carattere riportato nei limiti (mai sotto quello del formato). */
export function scalaValida(scala: number | null | undefined): number {
  if (scala === null || scala === undefined || !Number.isFinite(scala)) return SCALA_MIN_ETICHETTA;
  return Math.min(SCALA_MAX_ETICHETTA, Math.max(SCALA_MIN_ETICHETTA, Math.round(scala)));
}

/** Sposta un blocco di `delta` posizioni (−1 su, +1 giù); ai bordi non cambia nulla. */
export function spostaBlocco(
  ordine: readonly BloccoEtichetta[],
  blocco: BloccoEtichetta,
  delta: number,
): BloccoEtichetta[] {
  const i = ordine.indexOf(blocco);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ordine.length) return [...ordine];
  const nuovo = [...ordine];
  [nuovo[i], nuovo[j]] = [nuovo[j] as BloccoEtichetta, blocco];
  return nuovo;
}
