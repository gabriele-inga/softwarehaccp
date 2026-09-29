/**
 * Schemi Zod delle risposte dell'API (docs/06), condivisi da server e client: l'api li usa per
 * serializzare e generare l'OpenAPI, la web app per i tipi (e, dove serve, per validare).
 * Descrivono il JSON trasmesso: le date sono stringhe ISO 8601.
 */
import { z } from 'zod';
import { CAPACITA, FUNZIONALITA, LIVELLI, RUOLI } from './permessi.js';

/** Header obbligatorio sulle mutazioni (docs/06): un form di un altro sito non può impostarlo. */
export const HEADER_ANTI_CSRF = { nome: 'x-requested-with', valore: 'haccp' } as const;

/** Stati del tenant (enum `stato_tenant` di `packages/db`). */
export const STATI_TENANT = ['prova', 'attivo', 'sospeso', 'disdetto'] as const;
export type StatoTenant = (typeof STATI_TENANT)[number];

export const schemaErrore = z
  .object({
    errore: z.object({
      codice: z.string(),
      messaggio: z.string(),
      dettagli: z.unknown().optional(),
    }),
  })
  .meta({ id: 'Errore' });
export type CorpoErrore = z.infer<typeof schemaErrore>;

export const schemaUtentePubblico = z
  .object({
    id: z.string(),
    email: z.string(),
    nome: z.string(),
    cognome: z.string().nullable(),
    emailVerificata: z.boolean(),
  })
  .meta({ id: 'Utente' });
export type UtentePubblico = z.infer<typeof schemaUtentePubblico>;

export const schemaRispostaUtente = z.object({ utente: schemaUtentePubblico });
export type RispostaUtente = z.infer<typeof schemaRispostaUtente>;

export const schemaMembershipAttiva = z
  .object({
    id: z.uuid(),
    tenantId: z.uuid(),
    ruolo: z.enum(RUOLI),
    tutteLeSedi: z.boolean(),
    validoAl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'MembershipAttiva' });
export type MembershipAttivaApi = z.infer<typeof schemaMembershipAttiva>;

export const schemaRispostaMe = z.object({
  utente: schemaUtentePubblico,
  membership: z.array(schemaMembershipAttiva),
});
export type RispostaMe = z.infer<typeof schemaRispostaMe>;

const schemaPermesso = z.object({ livello: z.enum(LIVELLI), approvazione: z.boolean() });

export const schemaContesto = z
  .object({
    membershipId: z.uuid(),
    statoTenant: z.enum(STATI_TENANT),
    soloLettura: z.boolean(),
    ruolo: z.enum(RUOLI),
    sedi: z.union([z.literal('*'), z.array(z.uuid())]),
    permessi: z.record(z.enum(FUNZIONALITA), schemaPermesso),
    capacita: z.array(z.enum(CAPACITA)),
  })
  .meta({ id: 'Contesto' });
export type RispostaContesto = z.infer<typeof schemaContesto>;

/** Parametri delle rotte sotto `/t/:tenantId`. */
export const schemaParametriTenant = z.object({ tenantId: z.uuid() });
