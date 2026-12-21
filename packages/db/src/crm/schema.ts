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
  date,
  integer,
  jsonb,
  pgSchema,
  smallint,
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

// ── F-341: lavoro commerciale e riepiloghi (migrazione `0205_crm_lavoro.sql`) ──

export const aziendaScheda = schemaCrm.table('azienda_scheda', {
  aziendaId: uuid('azienda_id').primaryKey(),
  statoCommerciale: text('stato_commerciale').notNull().default('nuovo'),
  fineProva: date('fine_prova'),
  assegnatarioId: uuid('assegnatario_id'),
  aggiornatoIl: istante('aggiornato_il').notNull().defaultNow(),
  aggiornatoDa: uuid('aggiornato_da'),
});

export const referente = schemaCrm.table('referente', {
  id: uuid('id').primaryKey().defaultRandom(),
  aziendaId: uuid('azienda_id').notNull(),
  nome: text('nome').notNull(),
  ruolo: text('ruolo'),
  telefono: text('telefono'),
  email: text('email'),
  principale: boolean('principale').notNull().default(false),
  creatoIl: istante('creato_il').notNull().defaultNow(),
  creatoDa: uuid('creato_da').notNull(),
  aggiornatoIl: istante('aggiornato_il').notNull().defaultNow(),
  eliminatoIl: istante('eliminato_il'),
  versione: integer('versione').notNull().default(1),
});

export const nota = schemaCrm.table('nota', {
  id: uuid('id').primaryKey().defaultRandom(),
  aziendaId: uuid('azienda_id').notNull(),
  tipo: text('tipo').notNull(),
  testo: text('testo').notNull(),
  autoreId: uuid('autore_id').notNull(),
  chiaveInvio: text('chiave_invio'),
  creatoIl: istante('creato_il').notNull().defaultNow(),
  modificataIl: istante('modificata_il'),
  modificataDa: uuid('modificata_da'),
  eliminataIl: istante('eliminata_il'),
  versione: integer('versione').notNull().default(1),
});

export const promemoria = schemaCrm.table('promemoria', {
  id: uuid('id').primaryKey().defaultRandom(),
  aziendaId: uuid('azienda_id').notNull(),
  titolo: text('titolo').notNull(),
  scadenza: date('scadenza').notNull(),
  assegnatarioId: uuid('assegnatario_id').notNull(),
  stato: text('stato').notNull().default('aperto'),
  completatoIl: istante('completato_il'),
  completatoDa: uuid('completato_da'),
  notaEsitoId: uuid('nota_esito_id'),
  chiaveInvio: text('chiave_invio'),
  creatoDa: uuid('creato_da').notNull(),
  creatoIl: istante('creato_il').notNull().defaultNow(),
  versione: integer('versione').notNull().default(1),
});

export const etichetta = schemaCrm.table('etichetta', {
  id: uuid('id').primaryKey().defaultRandom(),
  nome: text('nome').notNull(),
  colore: text('colore').notNull(),
  creatoIl: istante('creato_il').notNull().defaultNow(),
});

export const aziendaEtichetta = schemaCrm.table('azienda_etichetta', {
  aziendaId: uuid('azienda_id').notNull(),
  etichettaId: uuid('etichetta_id').notNull(),
});

export const riepilogoAzienda = schemaCrm.table('riepilogo_azienda', {
  aziendaId: uuid('azienda_id').primaryKey(),
  ragioneSociale: text('ragione_sociale').notNull(),
  piva: text('piva'),
  tipologiaAttivita: text('tipologia_attivita'),
  stato: text('stato').notNull(),
  piano: text('piano').notNull(),
  eccezioni: integer('eccezioni').notNull().default(0),
  iscrittaIl: date('iscritta_il').notNull(),
  sediAttive: integer('sedi_attive').notNull().default(0),
  comuni: text('comuni').array().notNull().default([]),
  ultimoAccesso: date('ultimo_accesso'),
  ultimaOperazione: date('ultima_operazione'),
  utentiAttivi7: integer('utenti_attivi_7').notNull().default(0),
  utentiAttivi30: integer('utenti_attivi_30').notNull().default(0),
  utentiTotali: integer('utenti_totali').notNull().default(0),
  operazioni7: integer('operazioni_7').notNull().default(0),
  operazioni30: integer('operazioni_30').notNull().default(0),
  passoSede: date('passo_sede'),
  passoInvito: date('passo_invito'),
  passoGiro: date('passo_giro'),
  passoRegistrazione: date('passo_registrazione'),
  spazioByte: bigint('spazio_byte', { mode: 'number' }).notNull().default(0),
  indicatore: text('indicatore'),
  indicatoreRegola: smallint('indicatore_regola'),
  indicatoreNumeri: jsonb('indicatore_numeri').notNull().default({}),
  calcolatoIl: istante('calcolato_il').notNull(),
});

export const utilizzoGiornaliero = schemaCrm.table('utilizzo_giornaliero', {
  aziendaId: uuid('azienda_id').notNull(),
  giorno: date('giorno').notNull(),
  modulo: text('modulo').notNull(),
  operazioni: integer('operazioni').notNull(),
});

export const calcolo = schemaCrm.table('calcolo', {
  id: uuid('id').primaryKey().defaultRandom(),
  iniziatoIl: istante('iniziato_il').notNull().defaultNow(),
  finitoIl: istante('finito_il'),
  esito: text('esito').notNull().default('in_corso'),
  aziende: integer('aziende'),
  durataMs: integer('durata_ms'),
  errore: text('errore'),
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
  azienda_scheda: aziendaScheda,
  referente,
  nota,
  promemoria,
  etichetta,
  azienda_etichetta: aziendaEtichetta,
  riepilogo_azienda: riepilogoAzienda,
  utilizzo_giornaliero: utilizzoGiornaliero,
  calcolo,
} as const;
