/**
 * F-246: ricerca globale (Ctrl+K). Il server cerca nelle fonti dei moduli che l'utente può
 * leggere (ognuna col proprio controllo di permesso e la RLS di tenant e sede); le pagine
 * dell'app si cercano nel browser. Parametri tecnici, non valori HACCP.
 */
import { z } from 'zod';

/** Caratteri minimi della ricerca (sotto non si interroga il server). */
export const RICERCA_MIN_CARATTERI = 2;
export const RICERCA_MAX_CARATTERI = 100;
/** Risultati al massimo per ogni tipo. */
export const RICERCA_LIMITE_PER_TIPO = 5;

export const TIPI_RISULTATO_RICERCA = [
  'lotto',
  'preparazione',
  'ricetta',
  'materia_prima',
  'fornitore',
  'documento',
  // Collaudo M-09: in fondo, dopo i gruppi già esistenti.
  'non_conformita',
  'punto_controllo',
  'persona',
] as const;
export type TipoRisultatoRicerca = (typeof TIPI_RISULTATO_RICERCA)[number];

export const schemaFiltriRicerca = z.object({
  q: z.string().trim().min(RICERCA_MIN_CARATTERI).max(RICERCA_MAX_CARATTERI),
});

export const schemaRisultatoRicerca = z.object({
  tipo: z.enum(TIPI_RISULTATO_RICERCA),
  id: z.uuid(),
  titolo: z.string(),
  /** Seconda riga (codice del lotto, sede, categoria…), se c'è. */
  dettaglio: z.string().nullable(),
  /**
   * Sede del risultato (lotti, preparazioni, non conformità, punti di controllo, documenti di
   * sede), altrimenti `null`.
   */
  sedeId: z.uuid().nullable(),
});
export type RisultatoRicerca = z.infer<typeof schemaRisultatoRicerca>;

export const schemaRisultatiRicerca = z.object({ risultati: z.array(schemaRisultatoRicerca) });
export type RisultatiRicerca = z.infer<typeof schemaRisultatiRicerca>;
