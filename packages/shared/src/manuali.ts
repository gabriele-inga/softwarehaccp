/**
 * F-174: manuale HACCP della sede. È un documento dell'archivio (versioni, approvazione con
 * firma e storico di F-055…F-058) collegato alla sede: uno solo per sede. Si carica (PDF o Word)
 * oppure si compila da un modello di documento (F-166) e il PDF diventa una nuova versione.
 */
import { z } from 'zod';
import { schemaDettaglioDocumento } from './documenti.js';

/** Categoria dell'archivio usata (e creata se manca) per i manuali; con approvazione (F-058). */
export const CATEGORIA_MANUALE_HACCP = 'Manuale HACCP';
/** Titolo proposto per un nuovo manuale. */
export const TITOLO_MANUALE_HACCP = 'Manuale HACCP';
/** Codice del modello della piattaforma per compilare il manuale (solo strutturale, Q-115). */
export const MODELLO_MANUALE_HACCP = 'manuale-haccp';

export const schemaManualeSede = z
  .object({
    sedeId: z.uuid(),
    /** Chi chiede può creare il manuale o caricarne una versione (`documenti` in scrittura). */
    puoScrivere: z.boolean(),
    /** Il documento del manuale con le versioni; `null` se la sede non ne ha ancora uno. */
    dettaglio: schemaDettaglioDocumento.nullable(),
    /** Modello dell'ultima compilazione (per ricompilare dai valori precedenti), se c'è. */
    modelloId: z.string().nullable(),
  })
  .meta({ id: 'ManualeHaccp' });
export type ManualeSede = z.infer<typeof schemaManualeSede>;

const testo = (max: number) => z.string().trim().max(max);

export const schemaNuovoManuale = z.object({
  /** Titolo del documento (solo quando si crea; vuoto: "Manuale HACCP"). */
  titolo: testo(200).min(1).optional(),
  /** File caricato (PDF o Word) da salvare come nuova versione; senza file si prepara solo il
   *  documento, per compilarlo da un modello. */
  fileId: z.uuid().optional(),
  note: testo(1000).nullable().optional(),
});
export type NuovoManuale = z.input<typeof schemaNuovoManuale>;

export const schemaManualeCreato = z
  .object({
    documentoId: z.uuid(),
    /** Versione salvata con il file (in bozza se la categoria richiede approvazione). */
    versione: z
      .object({ numero: z.number().int(), stato: z.enum(['bozza', 'approvata', 'rifiutata']) })
      .nullable(),
  })
  .meta({ id: 'ManualeCreato' });
export type ManualeCreato = z.infer<typeof schemaManualeCreato>;
