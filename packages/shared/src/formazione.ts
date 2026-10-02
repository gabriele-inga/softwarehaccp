/**
 * Formazione del personale (F-059): attestati per addetto con scadenza inserita a mano (Q-015,
 * nessuna validità calcolata) e preavviso facoltativo per le scadenze.
 */
import { z } from 'zod';

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaDatiAttestato = z
  .object({
    addettoId: z.uuid(),
    tipo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
    ente: facoltativo(160),
    rilasciatoIl: z.iso.date(),
    scadeIl: z.iso.date().nullable().optional(),
    preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
    fileId: z.uuid().nullable().optional(),
  })
  .refine((v) => !v.scadeIl || v.scadeIl >= v.rilasciatoIl, {
    error: 'La scadenza non può precedere il rilascio',
    path: ['scadeIl'],
  });
export type DatiAttestato = z.input<typeof schemaDatiAttestato>;

export const schemaModificaAttestato = z.object({
  tipo: z.string().trim().min(1).max(120).optional(),
  ente: facoltativo(160),
  rilasciatoIl: z.iso.date().optional(),
  scadeIl: z.iso.date().nullable().optional(),
  preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
  fileId: z.uuid().nullable().optional(),
  attivo: z.boolean().optional(),
});

export const schemaAttestato = z
  .object({
    id: z.uuid(),
    addettoId: z.uuid(),
    addetto: z.string(),
    tipo: z.string(),
    ente: z.string().nullable(),
    rilasciatoIl: z.string(),
    scadeIl: z.string().nullable(),
    preavvisoGiorni: z.number().int().nullable(),
    fileId: z.uuid().nullable(),
    attivo: z.boolean(),
    statoScadenza: z.enum(['nessuna', 'valido', 'in_scadenza', 'scaduto']),
  })
  .meta({ id: 'AttestatoFormazione' });
export type Attestato = z.infer<typeof schemaAttestato>;
export const schemaElencoAttestati = z.object({ attestati: z.array(schemaAttestato) });
export const schemaFiltriAttestati = z.object({
  addetto: z.uuid().optional(),
  archiviati: z.stringbool().optional(),
});
