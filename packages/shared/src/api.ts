/**
 * Schemi Zod delle risposte dell'API (docs/06), condivisi da server e client: l'api li usa per
 * serializzare e generare l'OpenAPI, la web app per i tipi (e, dove serve, per validare).
 * Descrivono il JSON trasmesso: le date sono stringhe ISO 8601.
 */
import { z } from 'zod';
import { CAPACITA, FUNZIONALITA, LIVELLI, RUOLI } from './permessi.js';
import { FUNZIONI, PIANI } from './piani.js';
import { STATI_SCANSIONE } from './antivirus.js';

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

/**
 * Esito del login (F-011): `accesso` ⇒ sessione aperta (con `attivaDueFattori` se la 2FA è
 * obbligatoria ma non ancora attivata: le rotte aziendali restano chiuse finché non si attiva);
 * `codice_richiesto` ⇒ password corretta, serve il codice TOTP (`/auth/2fa/verifica`).
 */
export const schemaRispostaLogin = z
  .discriminatedUnion('esito', [
    z.object({
      esito: z.literal('accesso'),
      utente: schemaUtentePubblico,
      attivaDueFattori: z.boolean(),
    }),
    z.object({ esito: z.literal('codice_richiesto') }),
  ])
  .meta({ id: 'RispostaLogin' });
export type RispostaLogin = z.infer<typeof schemaRispostaLogin>;

/** F-011: attivazione avviata. `segreto` in base32 per l'inserimento manuale nell'app. */
export const schemaAttivazioneDueFattori = z
  .object({ segreto: z.string(), uri: z.string(), qrSvg: z.string() })
  .meta({ id: 'AttivazioneDueFattori' });
export type AttivazioneDueFattori = z.infer<typeof schemaAttivazioneDueFattori>;

/** F-011: codici di backup, mostrati una sola volta alla conferma dell'attivazione. */
export const schemaCodiciBackup = z
  .object({ codiciBackup: z.array(z.string()) })
  .meta({ id: 'CodiciBackup' });
export type CodiciBackup = z.infer<typeof schemaCodiciBackup>;

export const schemaMembershipAttiva = z
  .object({
    id: z.uuid(),
    tenantId: z.uuid(),
    /** F-119: per il selettore azienda. */
    ragioneSociale: z.string(),
    statoTenant: z.enum(STATI_TENANT),
    ruolo: z.enum(RUOLI),
    tutteLeSedi: z.boolean(),
    validoAl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'MembershipAttiva' });
export type MembershipAttivaApi = z.infer<typeof schemaMembershipAttiva>;

/** F-011: stato della 2FA dell'utente. `richiesta`: Admin o Consulente in almeno un'azienda. */
export const schemaStatoDueFattori = z
  .object({ richiesta: z.boolean(), attiva: z.boolean() })
  .meta({ id: 'StatoDueFattori' });
export type StatoDueFattori = z.infer<typeof schemaStatoDueFattori>;

export const schemaRispostaMe = z.object({
  utente: schemaUtentePubblico,
  membership: z.array(schemaMembershipAttiva),
  dueFattori: schemaStatoDueFattori,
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
    /** F-013: piano, funzioni incluse e limiti dell'azienda. */
    piano: z.enum(PIANI),
    funzioni: z.array(z.enum(FUNZIONI)),
    limiti: z.object({ sedi: z.number().int().nullable(), storageGb: z.number().nullable() }),
  })
  .meta({ id: 'Contesto' });
export type RispostaContesto = z.infer<typeof schemaContesto>;

/** Parametri delle rotte sotto `/t/:tenantId`. */
export const schemaParametriTenant = z.object({ tenantId: z.uuid() });

/*
 * File (F-012). Tipi ammessi riconosciuti dai primi byte del contenuto: documenti PDF e foto
 * (e Word solo nell'archivio documenti, F-174).
 * La dimensione massima è un parametro tecnico (`FILE_DIMENSIONE_MAX_MB` dell'api).
 */
export const TIPI_FILE_AMMESSI = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  // F-174: documenti Word (solo per l'archivio documenti, es. il manuale HACCP).
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
] as const;
export type TipoFile = (typeof TIPI_FILE_AMMESSI)[number];

/** F-174: tipi ammessi solo per la funzionalità `documenti` (non per foto e allegati). */
export const TIPI_FILE_SOLO_DOCUMENTI: readonly TipoFile[] = [
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
];

export const schemaRichiestaCaricamento = z.object({
  nome: z.string().trim().min(1).max(255),
  mime: z.string().max(100),
  dimensione: z.number().int().positive(),
  sha256: z
    .string()
    .toLowerCase()
    .regex(/^[0-9a-f]{64}$/, { error: 'SHA-256 non valido' }),
  funzionalita: z.enum(FUNZIONALITA),
  sedeId: z.uuid().nullable().default(null),
});
export type RichiestaCaricamento = z.input<typeof schemaRichiestaCaricamento>;

export const schemaCaricamento = z
  .object({
    fileId: z.uuid(),
    /** PUT diretto sullo storage, con esattamente questi header. */
    url: z.string(),
    headers: z.record(z.string(), z.string()),
    scadeIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'Caricamento' });

export const schemaFile = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid().nullable(),
    funzionalita: z.enum(FUNZIONALITA),
    nome: z.string(),
    mime: z.string(),
    dimensione: z.number().int(),
    sha256: z.string(),
    caricatoIl: z.iso.datetime({ offset: true }),
    /** F-100: esito della scansione antivirus (`infetto` ⇒ non scaricabile). */
    statoScansione: z.enum(STATI_SCANSIONE).optional(),
  })
  .meta({ id: 'File' });
export type FileApi = z.infer<typeof schemaFile>;

export const schemaScaricamento = z
  .object({ url: z.string(), scadeIl: z.iso.datetime({ offset: true }) })
  .meta({ id: 'Scaricamento' });

export const schemaParametriFile = z.object({ tenantId: z.uuid(), fileId: z.uuid() });
