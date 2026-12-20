/**
 * F-340: tabelle dello schema `crm` (CRM interno, docs/12-crm.md §3.4), solo per i tipi.
 * Il DDL vero è scritto a mano nelle migrazioni `--custom` (`0204_crm_accesso.sql`): questo file
 * non è letto da `drizzle-kit` e `schema.test.ts` controlla che le colonne coincidano.
 * Qui si dice `azienda_id`, mai `tenant_id`.
 */
import {
  bigint,
  bigserial,
  boolean,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const schemaCrm = pgSchema('crm');

const istante = (nome: string) => timestamp(nome, { withTimezone: true });

export const operatore = schemaCrm.table('operatore', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  nome: text('nome').notNull(),
  passwordHash: text('password_hash'),
  passwordCambiataIl: istante('password_cambiata_il'),
  /** Sempre cifrato: la chiave sta solo nel file d'ambiente del servizio. */
  totpSegreto: text('totp_segreto'),
  totpAttivatoIl: istante('totp_attivato_il'),
  totpUltimoPasso: bigint('totp_ultimo_passo', { mode: 'number' }),
  disattivatoIl: istante('disattivato_il'),
  creatoIl: istante('creato_il').notNull().defaultNow(),
  aggiornatoIl: istante('aggiornato_il').notNull().defaultNow(),
});

export const attivazione = schemaCrm.table('attivazione', {
  id: uuid('id').primaryKey().defaultRandom(),
  operatoreId: uuid('operatore_id').notNull(),
  scopo: text('scopo').notNull(),
  tokenHash: text('token_hash').notNull(),
  scadeIl: istante('scade_il').notNull(),
  tentativi: integer('tentativi').notNull().default(0),
  passwordHashProvvisorio: text('password_hash_provvisorio'),
  totpSegretoProvvisorio: text('totp_segreto_provvisorio'),
  usatoIl: istante('usato_il'),
  annullatoIl: istante('annullato_il'),
  creatoIl: istante('creato_il').notNull().defaultNow(),
});

export const codiceRecupero = schemaCrm.table('codice_recupero', {
  id: uuid('id').primaryKey().defaultRandom(),
  operatoreId: uuid('operatore_id').notNull(),
  codiceHash: text('codice_hash').notNull(),
  usatoIl: istante('usato_il'),
  creatoIl: istante('creato_il').notNull().defaultNow(),
});

export const sfida = schemaCrm.table('sfida', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull(),
  operatoreId: uuid('operatore_id'),
  tentativi: integer('tentativi').notNull().default(0),
  scadeIl: istante('scade_il').notNull(),
  creatoIl: istante('creato_il').notNull().defaultNow(),
});

export const sessione = schemaCrm.table('sessione', {
  id: uuid('id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull(),
  operatoreId: uuid('operatore_id').notNull(),
  creatoIl: istante('creato_il').notNull().defaultNow(),
  ultimaAttivitaIl: istante('ultima_attivita_il').notNull().defaultNow(),
  scadeIl: istante('scade_il').notNull(),
  chiusaIl: istante('chiusa_il'),
  motivoChiusura: text('motivo_chiusura'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  userAgentHash: text('user_agent_hash').notNull(),
  confermeFallite: integer('conferme_fallite').notNull().default(0),
});

export const bloccoAccesso = schemaCrm.table('blocco_accesso', {
  chiave: text('chiave').primaryKey(),
  falliti: integer('falliti').notNull().default(0),
  finestraDal: istante('finestra_dal').notNull().defaultNow(),
  bloccatoFino: istante('bloccato_fino'),
  avvisatoIl: istante('avvisato_il'),
});

export const registro = schemaCrm.table('registro', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  progressivo: bigint('progressivo', { mode: 'number' }).notNull(),
  il: istante('il').notNull().defaultNow(),
  attore: text('attore').notNull(),
  operatoreId: uuid('operatore_id'),
  azione: text('azione').notNull(),
  esito: text('esito').notNull().default('ok'),
  aziendaId: uuid('azienda_id'),
  dettagli: jsonb('dettagli').notNull().default({}),
  ip: text('ip'),
  userAgent: text('user_agent'),
  requestId: text('request_id'),
  hashPrec: text('hash_prec'),
  hash: text('hash').notNull(),
});

export const registroTesta = schemaCrm.table('registro_testa', {
  unica: boolean('unica').primaryKey().default(true),
  progressivo: bigint('progressivo', { mode: 'number' }).notNull(),
  hash: text('hash').notNull(),
});

/** Tutte le tabelle dichiarate, per il confronto con il catalogo. */
export const TABELLE_CRM = {
  operatore,
  attivazione,
  codice_recupero: codiceRecupero,
  sfida,
  sessione,
  blocco_accesso: bloccoAccesso,
  registro,
  registro_testa: registroTesta,
} as const;
