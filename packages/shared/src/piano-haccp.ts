/**
 * Piano HACCP (F-060): piano aziendale o di sede, versioni e sezioni in markdown. Le sezioni di
 * partenza sono solo **titoli** da completare con il consulente: nessun contenuto normativo.
 */
import { z } from 'zod';

/** Titoli delle sezioni proposte a un nuovo piano (modificabili ed eliminabili, Q-002). */
export const SEZIONI_PIANO_PARTENZA: readonly { chiave: string; titolo: string }[] = [
  { chiave: 'attivita', titolo: 'Descrizione dell’attività' },
  { chiave: 'gruppo', titolo: 'Gruppo di lavoro e responsabilità' },
  { chiave: 'prodotti', titolo: 'Prodotti e destinazione d’uso' },
  { chiave: 'prerequisiti', titolo: 'Programmi di prerequisiti' },
  { chiave: 'processo', titolo: 'Diagramma di flusso' },
  { chiave: 'pericoli', titolo: 'Analisi dei pericoli' },
  { chiave: 'punti_critici', titolo: 'Punti critici e di controllo' },
  { chiave: 'verifica', titolo: 'Verifica e revisione del piano' },
  { chiave: 'registrazioni', titolo: 'Documentazione e registrazioni' },
];

export const STATI_VERSIONE_PIANO = [
  'bozza',
  'in_approvazione',
  'approvata',
  'superata',
  'rifiutata',
] as const;

/**
 * Markdown salvato senza HTML (i tag si tolgono) né caratteri di controllo: il testo si mostra
 * sempre come testo, mai come HTML.
 */
export function sanitizzaMarkdown(testo: string): string {
  const senzaTag = testo.replace(/\r\n?/g, '\n').replace(/<[^>]*>/g, '');
  // Caratteri di controllo tolti, tranne a capo e tabulazione.
  return [...senzaTag]
    .filter((c) => {
      const n = c.charCodeAt(0);
      return c === '\n' || c === '\t' || (n >= 32 && n !== 127);
    })
    .join('');
}

const markdown = z.string().max(50_000).transform(sanitizzaMarkdown);

export const schemaNuovoPiano = z.object({
  titolo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(160),
  sedeId: z.uuid().nullable().optional(),
});
export type NuovoPiano = z.input<typeof schemaNuovoPiano>;

export const schemaVersionePiano = z.object({
  id: z.uuid(),
  numero: z.number().int(),
  stato: z.enum(STATI_VERSIONE_PIANO),
});

export const schemaPianoHaccp = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid().nullable(),
    titolo: z.string(),
    versione: schemaVersionePiano.nullable(),
  })
  .meta({ id: 'PianoHaccp' });
export type PianoHaccp = z.infer<typeof schemaPianoHaccp>;
export const schemaElencoPianiHaccp = z.object({ piani: z.array(schemaPianoHaccp) });

export const schemaSezionePiano = z
  .object({
    id: z.uuid(),
    chiave: z.string(),
    titolo: z.string(),
    contenuto: z.string(),
    ordine: z.number().int(),
    /** F-065: riferimenti normativi collegati (titolo ed estremi), nel dettaglio del piano. */
    riferimenti: z
      .array(z.object({ id: z.uuid(), titolo: z.string(), estremi: z.string().nullable() }))
      .optional(),
  })
  .meta({ id: 'SezionePiano' });
export type SezionePiano = z.infer<typeof schemaSezionePiano>;

export const schemaDettaglioPiano = z
  .object({
    piano: schemaPianoHaccp,
    sezioni: z.array(schemaSezionePiano),
    /** Il contenuto si modifica solo in bozza e con `piano` in scrittura. */
    modificabile: z.boolean(),
  })
  .meta({ id: 'DettaglioPiano' });
export type DettaglioPiano = z.infer<typeof schemaDettaglioPiano>;

export const schemaNuovaSezione = z.object({
  titolo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(160),
  contenuto: markdown.optional(),
});
export const schemaModificaSezione = z.object({
  titolo: z.string().trim().min(1).max(160).optional(),
  contenuto: markdown.optional(),
});
export type ModificaSezione = z.input<typeof schemaModificaSezione>;
export const schemaOrdineSezioni = z.object({ ordine: z.array(z.uuid()).min(1).max(200) });
