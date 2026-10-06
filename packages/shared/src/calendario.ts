/** F-097: calendario delle attività di una sede (controlli, manutenzioni, scadenze). */
import { z } from 'zod';

export const TIPI_EVENTO_CALENDARIO = [
  'controllo',
  'manutenzione',
  'documento',
  'formazione',
  /** F-163: audit interni (funzione Pro `audit_interni`). */
  'audit',
] as const;
export type TipoEventoCalendario = (typeof TIPI_EVENTO_CALENDARIO)[number];

/** Giorni al massimo in una richiesta (un mese abbondante con le settimane a cavallo). */
export const MASSIMO_GIORNI_CALENDARIO = 62;

export const schemaFiltriCalendario = z
  .object({
    dal: z.iso.date(),
    al: z.iso.date(),
    /** Tipi separati da virgola; vuoto = tutti. */
    tipi: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',') : []))
      .pipe(z.array(z.enum(TIPI_EVENTO_CALENDARIO))),
  })
  .refine((f) => f.dal <= f.al, { error: 'Periodo non valido' })
  .refine((f) => (Date.parse(f.al) - Date.parse(f.dal)) / 86_400_000 < MASSIMO_GIORNI_CALENDARIO, {
    error: `Al massimo ${String(MASSIMO_GIORNI_CALENDARIO)} giorni`,
  });

export const STATI_EVENTO_CALENDARIO = [
  /** Controlli: finestra registrata (`atteso`), fatta, mancata, oppure solo prevista. */
  'atteso',
  'eseguito',
  'mancato',
  'previsto',
  /** Scadenze. */
  'valido',
  'in_scadenza',
  'scaduto',
] as const;

export const schemaEventoCalendario = z.object({
  tipo: z.enum(TIPI_EVENTO_CALENDARIO),
  /** Controllo atteso, piano di manutenzione, documento o attestato (vuoto per i previsti). */
  id: z.string(),
  giorno: z.iso.date(),
  /** Ora locale `HH:MM` di inizio della finestra (solo controlli). */
  ora: z.string().nullable(),
  titolo: z.string(),
  stato: z.enum(STATI_EVENTO_CALENDARIO),
  puntoId: z.uuid().nullable(),
  attrezzaturaId: z.uuid().nullable(),
  documentoId: z.uuid().nullable(),
  /** F-163: audit interno da aprire. */
  verificaId: z.uuid().nullable(),
  sedeId: z.uuid().nullable(),
});
export type EventoCalendario = z.infer<typeof schemaEventoCalendario>;
export const schemaCalendario = z
  .object({ dal: z.iso.date(), al: z.iso.date(), eventi: z.array(schemaEventoCalendario) })
  .meta({ id: 'Calendario' });
export type Calendario = z.infer<typeof schemaCalendario>;
