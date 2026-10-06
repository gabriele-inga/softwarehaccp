/**
 * Piano HACCP (F-060): piano aziendale o di sede, versioni e sezioni in markdown. Le sezioni di
 * partenza sono solo **titoli** da completare con il consulente: nessun contenuto normativo.
 */
import { schemaPosizione } from './diagramma.js';
import { z } from 'zod';
import { schemaPericolo, schemaPuntoCritico } from './pericoli.js';
import { schemaVoceVersionePiano } from './revisioni-piano.js';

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
    /** F-061: fasi di processo e diagramma caricato (file del piano). */
    fasi: z.array(z.lazy(() => schemaFase)).optional(),
    diagrammaFileId: z.uuid().nullable().optional(),
    /** F-062: pericoli per fase con il valore della matrice. */
    pericoli: z.array(schemaPericolo).optional(),
    /** F-063: punti critici con i punti di controllo collegati per codice. */
    puntiCritici: z.array(schemaPuntoCritico).optional(),
    /** F-064: tutte le versioni (dalla più recente) e quella in vigore (ultima approvata). */
    versioni: z.array(schemaVoceVersionePiano).optional(),
    versioneInVigoreId: z.uuid().nullable().optional(),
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

/** F-061: fase di processo con i predecessori (id di altre fasi della stessa versione). */
export const schemaDatiFase = z.object({
  codice: z
    .string()
    .trim()
    .max(20)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(160),
  descrizione: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => (v === '' ? null : sanitizzaMarkdown(v)))
    .nullable()
    .optional(),
  precedenti: z
    .array(z.uuid())
    .max(50)
    .refine((v) => new Set(v).size === v.length, { error: 'Predecessori ripetuti' })
    .optional(),
  /** F-096: posizione nel diagramma (vuota: disposizione automatica). */
  posizione: schemaPosizione.nullable().optional(),
});
export type DatiFase = z.input<typeof schemaDatiFase>;

export const schemaFase = z
  .object({
    id: z.uuid(),
    codice: z.string().nullable(),
    nome: z.string(),
    descrizione: z.string().nullable(),
    ordine: z.number().int(),
    precedenti: z.array(z.uuid()),
    posizione: schemaPosizione.nullable(),
  })
  .meta({ id: 'FaseProcesso' });
export type Fase = z.infer<typeof schemaFase>;

/**
 * F-061: errore nei predecessori di una fase (nel grafo `fasi` con la fase già aggiornata):
 * predecessore inesistente o la fase stessa, oppure un ciclo. `null` se il grafo è valido.
 */
export function erroreFasi(
  fasi: readonly { id: string; precedenti: readonly string[] }[],
): 'PREDECESSORE_NON_VALIDO' | 'CICLO' | null {
  const ids = new Set(fasi.map((f) => f.id));
  for (const f of fasi) {
    if (f.precedenti.some((p) => p === f.id || !ids.has(p))) return 'PREDECESSORE_NON_VALIDO';
  }
  // Ordinamento topologico (Kahn): se non si visitano tutte le fasi c'è un ciclo.
  const entranti = new Map(fasi.map((f) => [f.id, f.precedenti.length]));
  const coda = fasi.filter((f) => f.precedenti.length === 0).map((f) => f.id);
  let visitate = 0;
  while (coda.length > 0) {
    const id = coda.shift() ?? '';
    visitate++;
    for (const f of fasi) {
      if (!f.precedenti.includes(id)) continue;
      const n = (entranti.get(f.id) ?? 0) - 1;
      entranti.set(f.id, n);
      if (n === 0) coda.push(f.id);
    }
  }
  return visitate === fasi.length ? null : 'CICLO';
}
