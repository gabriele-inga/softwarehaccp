/**
 * Audit interni con checklist (F-098, funzione Pro `audit_interni`): checklist configurate dal
 * consulente (nessuna precaricata), verifiche pianificate per sede, esito per voce; le voci
 * non conformi aprono NC con origine `audit`.
 */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);

export const schemaVoceChecklist = z.object({
  /** Vuoto nella creazione: lo assegna il server. */
  id: z.uuid().optional(),
  testo: testo(500).min(1, { error: 'Campo obbligatorio' }),
  sezione: testo(120).nullable().optional(),
});
export const schemaDatiChecklistVerifica = z.object({
  nome: testo(120).min(1, { error: 'Campo obbligatorio' }),
  descrizione: testo(1000).nullable().optional(),
  voci: z.array(schemaVoceChecklist).min(1, { error: 'Almeno una voce' }).max(200),
});
export type DatiChecklistVerifica = z.input<typeof schemaDatiChecklistVerifica>;
export const schemaModificaChecklistVerifica = schemaDatiChecklistVerifica
  .partial()
  .extend({ attiva: z.boolean().optional() });

export const schemaVoceChecklistSalvata = z.object({
  id: z.uuid(),
  testo: z.string(),
  sezione: z.string().nullable(),
});
export type VoceChecklist = z.infer<typeof schemaVoceChecklistSalvata>;
export const schemaChecklistVerifica = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    descrizione: z.string().nullable(),
    voci: z.array(schemaVoceChecklistSalvata),
    attiva: z.boolean(),
  })
  .meta({ id: 'ChecklistVerifica' });
export type ChecklistVerifica = z.infer<typeof schemaChecklistVerifica>;
export const schemaElencoChecklistVerifica = z.object({
  checklist: z.array(schemaChecklistVerifica),
});

export const ESITI_VOCE_VERIFICA = ['conforme', 'non_conforme', 'non_applicabile'] as const;
export type EsitoVoceVerifica = (typeof ESITI_VOCE_VERIFICA)[number];
export const STATI_VERIFICA = ['pianificata', 'completata', 'annullata'] as const;

export const schemaNuovaVerifica = z.object({
  checklistId: z.uuid(),
  pianificataIl: z.iso.date(),
  auditore: testo(120).nullable().optional(),
});
export type NuovaVerifica = z.input<typeof schemaNuovaVerifica>;

export const schemaEsitoVoceInviato = z.object({
  esito: z.enum(ESITI_VOCE_VERIFICA),
  note: testo(1000).nullable().optional(),
});
/** Compilazione (anche parziale); `completa` chiude la verifica e apre le NC. */
export const schemaCompilazioneVerifica = z.object({
  esiti: z.record(z.uuid(), schemaEsitoVoceInviato),
  auditore: testo(120).nullable().optional(),
  note: testo(2000).nullable().optional(),
  completa: z.boolean().optional(),
});
export type CompilazioneVerifica = z.input<typeof schemaCompilazioneVerifica>;

export const schemaEsitoVoce = z.object({
  esito: z.enum(ESITI_VOCE_VERIFICA),
  note: z.string().nullable(),
  /** NC aperta alla chiusura della verifica (voci non conformi). */
  ncId: z.uuid().nullable(),
});
export type EsitoVoce = z.infer<typeof schemaEsitoVoce>;

export const schemaVerificaInterna = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    checklistId: z.uuid(),
    titolo: z.string(),
    voci: z.array(schemaVoceChecklistSalvata),
    pianificataIl: z.iso.date(),
    stato: z.enum(STATI_VERIFICA),
    auditore: z.string().nullable(),
    esiti: z.record(z.string(), schemaEsitoVoce),
    note: z.string().nullable(),
    eseguitaIl: z.iso.datetime({ offset: true }).nullable(),
    completataDa: z.string().nullable(),
  })
  .meta({ id: 'VerificaInterna' });
export type VerificaInterna = z.infer<typeof schemaVerificaInterna>;
export const schemaElencoVerificheInterne = z.object({
  verifiche: z.array(schemaVerificaInterna),
});
