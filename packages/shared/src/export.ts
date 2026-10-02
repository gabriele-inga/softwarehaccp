/** Esportazioni PDF (F-076): richiesta, stato e collegamento di scaricamento a scadenza. */
import { z } from 'zod';

/** Coda del worker che genera i PDF: dati solo identificativi. */
export const CODA_EXPORT = 'export-pdf';
export const schemaJobExport = z.object({ tenantId: z.uuid(), exportId: z.uuid() });

/** Tipi disponibili (registri e piano si aggiungono con F-077/F-078). */
export const TIPI_EXPORT = ['prova'] as const;
export type TipoExport = (typeof TIPI_EXPORT)[number];

/** Giorni in cui il PDF resta scaricabile (parametro tecnico, non un valore HACCP). */
export const GIORNI_VALIDITA_EXPORT = 7;

export const schemaRichiestaExport = z.object({
  tipo: z.enum(TIPI_EXPORT),
  sedeId: z.uuid().nullable().optional(),
});
export type RichiestaExport = z.input<typeof schemaRichiestaExport>;

export const STATI_EXPORT = ['in_coda', 'in_corso', 'completato', 'errore', 'scaduto'] as const;

export const schemaExport = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPI_EXPORT),
    sedeId: z.uuid().nullable(),
    stato: z.enum(STATI_EXPORT),
    creatoIl: z.iso.datetime({ offset: true }),
    completatoIl: z.iso.datetime({ offset: true }).nullable(),
    scadeIl: z.iso.datetime({ offset: true }).nullable(),
    impronta: z.string().nullable(),
    /** URL firmato di breve durata, solo per i PDF completati e non scaduti. */
    url: z.string().nullable(),
  })
  .meta({ id: 'Export' });
export type Export = z.infer<typeof schemaExport>;
export const schemaElencoExport = z.object({ export: z.array(schemaExport) });
