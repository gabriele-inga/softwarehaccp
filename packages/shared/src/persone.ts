/**
 * Persone e inviti (F-020, docs/08): invito via email con ruolo e sedi, token monouso a scadenza.
 * L'auditor ha una membership a tempo (F-024) e non si invita da qui.
 */
import { z } from 'zod';
import { RUOLI } from './permessi.js';

export const RUOLI_INVITABILI = [
  'admin',
  'responsabile_haccp',
  'dipendente',
  'consulente',
] as const;
export type RuoloInvitabile = (typeof RUOLI_INVITABILI)[number];

const sediAssegnate = {
  tutteLeSedi: z.boolean(),
  sedi: z.array(z.uuid()).max(200),
};
const almenoUnaSede = (v: { tutteLeSedi?: boolean; sedi?: string[] }) =>
  v.tutteLeSedi !== false || (v.sedi?.length ?? 0) > 0;

export const schemaNuovoInvito = z
  .object({
    email: z.email({ error: 'Email non valida' }).trim().toLowerCase().max(254),
    ruolo: z.enum(RUOLI_INVITABILI),
    ...sediAssegnate,
  })
  .refine(almenoUnaSede, { error: 'Scegli almeno una sede', path: ['sedi'] });
export type NuovoInvito = z.input<typeof schemaNuovoInvito>;

export const schemaModificaMembro = z
  .object({
    ruolo: z.enum(RUOLI_INVITABILI).optional(),
    tutteLeSedi: z.boolean().optional(),
    sedi: z.array(z.uuid()).max(200).optional(),
  })
  .refine(almenoUnaSede, { error: 'Scegli almeno una sede', path: ['sedi'] });
export type ModificaMembro = z.input<typeof schemaModificaMembro>;

export const schemaMembro = z.object({
  id: z.uuid(),
  utenteId: z.uuid(),
  nome: z.string(),
  email: z.string(),
  ruolo: z.enum(RUOLI),
  stato: z.enum(['invitato', 'attivo', 'sospeso', 'revocato']),
  tutteLeSedi: z.boolean(),
  sedi: z.array(z.uuid()),
  /** È chi sta guardando (non può modificarsi). */
  io: z.boolean(),
});
export type MembroApi = z.infer<typeof schemaMembro>;

export const schemaInvitoInAttesa = z.object({
  id: z.uuid(),
  email: z.string(),
  ruolo: z.enum(RUOLI),
  tutteLeSedi: z.boolean(),
  sedi: z.array(z.uuid()),
  scadeIl: z.iso.datetime({ offset: true }),
  scaduto: z.boolean(),
});

export const schemaPersone = z
  .object({ membri: z.array(schemaMembro), inviti: z.array(schemaInvitoInAttesa) })
  .meta({ id: 'Persone' });
export type Persone = z.infer<typeof schemaPersone>;

/** Invito visto da chi lo riceve (link dell'email). */
export const schemaInvitoRicevuto = z.object({
  azienda: z.string(),
  ruolo: z.enum(RUOLI),
  email: z.string(),
  stato: z.enum(['valido', 'scaduto', 'usato']),
});
export type InvitoRicevuto = z.infer<typeof schemaInvitoRicevuto>;

export const schemaTokenInvito = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/) });
export const schemaInvitoAccettato = z.object({ tenantId: z.uuid() });
