/** Consultazione dell'audit log (F-081): filtri, voci con prima/dopo, verifica della catena. */
import { z } from 'zod';

export const schemaFiltriAudit = z.object({
  utenteId: z.uuid().optional(),
  entitaTipo: z.string().trim().min(1).max(60).optional(),
  entitaId: z.uuid().optional(),
  azione: z.string().trim().min(1).max(60).optional(),
  /** Date locali (estremi compresi). */
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
  /** Progressivo dell'ultima voce già vista. */
  cursore: z.coerce.number().int().positive().optional(),
});
export type FiltriAudit = z.input<typeof schemaFiltriAudit>;

export const schemaVoceAudit = z
  .object({
    progressivo: z.number().int(),
    il: z.iso.datetime({ offset: true }),
    /** `piattaforma`: noi, dal CRM interno (F-352). */
    attore: z.enum(['utente', 'sistema', 'piattaforma']),
    utente: z.object({ id: z.uuid(), nome: z.string() }).nullable(),
    azione: z.string(),
    entitaTipo: z.string(),
    entitaId: z.uuid().nullable(),
    sedeId: z.uuid().nullable(),
    prima: z.unknown().nullable(),
    dopo: z.unknown().nullable(),
    motivo: z.string().nullable(),
  })
  .meta({ id: 'VoceAudit' });
export type VoceAudit = z.infer<typeof schemaVoceAudit>;

export const schemaElencoAudit = z.object({
  voci: z.array(schemaVoceAudit),
  cursore: z.number().int().nullable(),
});

export const schemaVerificaAudit = z
  .object({
    valida: z.boolean(),
    righe: z.number().int(),
    primoAnelloRotto: z.number().int().nullable(),
    motivo: z.string().nullable(),
  })
  .meta({ id: 'VerificaAudit' });
export type VerificaAudit = z.infer<typeof schemaVerificaAudit>;
