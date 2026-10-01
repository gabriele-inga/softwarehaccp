/**
 * Addetti e Responsabile HACCP (F-019, docs/05): anagrafica del personale (anche senza account),
 * sedi in cui lavora, utente collegato facoltativo; storico dei Responsabili HACCP, aziendale o
 * per sede, con date dal/al.
 */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);

export const schemaDatiAddetto = z.object({
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  cognome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  mansione: testo(120)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  sedi: z
    .array(z.uuid())
    .max(200)
    .optional()
    .transform((v) => [...new Set(v ?? [])]),
  /** Utente (membro attivo dell'azienda) collegato all'addetto. */
  utenteId: z.uuid().nullable().optional(),
  attivo: z.boolean().optional(),
  dataCessazione: z.iso.date().nullable().optional(),
});
export type DatiAddetto = z.input<typeof schemaDatiAddetto>;

export const schemaAddetto = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    cognome: z.string(),
    mansione: z.string().nullable(),
    sedi: z.array(z.uuid()),
    utente: z.object({ id: z.uuid(), nome: z.string() }).nullable(),
    attivo: z.boolean(),
    dataCessazione: z.iso.date().nullable(),
  })
  .meta({ id: 'Addetto' });
export type Addetto = z.infer<typeof schemaAddetto>;

export const schemaNominaResponsabile = z.object({
  addettoId: z.uuid(),
  /** `null` = Responsabile HACCP aziendale. */
  sedeId: z.uuid().nullable(),
  dal: z.iso.date(),
});
export type NominaResponsabile = z.input<typeof schemaNominaResponsabile>;

export const schemaResponsabileHaccp = z.object({
  id: z.uuid(),
  sedeId: z.uuid().nullable(),
  addetto: z.object({ id: z.uuid(), nome: z.string() }),
  dal: z.iso.date(),
  al: z.iso.date().nullable(),
});
export type ResponsabileHaccp = z.infer<typeof schemaResponsabileHaccp>;

export const schemaElencoAddetti = z.object({
  addetti: z.array(schemaAddetto),
  responsabili: z.array(schemaResponsabileHaccp),
});
export const schemaFiltriAddetti = z.object({
  q: z.string().trim().max(100).optional(),
  tutti: z.stringbool().optional(),
});
