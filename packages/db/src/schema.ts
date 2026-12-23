/**
 * Schema Drizzle (docs/05 §1–2). Le policy RLS, i ruoli e i GRANT non sono esprimibili qui:
 * stanno nelle migrazioni SQL personalizzate (`migrations/0002_rls.sql`, `0004_grant_auth.sql`).
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const citext = customType<{ data: string }>({ dataType: () => 'citext' });

const id = () =>
  uuid('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`);
const creatoIl = () => timestamp('creato_il', { withTimezone: true }).notNull().defaultNow();
const aggiornatoIl = () =>
  timestamp('aggiornato_il', { withTimezone: true }).notNull().defaultNow();

export const statoTenant = pgEnum('stato_tenant', ['prova', 'attivo', 'sospeso', 'disdetto']);
export const statoUtente = pgEnum('stato_utente', ['attivo', 'disattivato', 'pseudonimizzato']);
export const ruoloMembership = pgEnum('ruolo_membership', [
  'admin',
  'responsabile_haccp',
  'dipendente',
  'consulente',
  'auditor',
]);
export const statoMembership = pgEnum('stato_membership', [
  'invitato',
  'attivo',
  'sospeso',
  'revocato',
]);

/** Azienda cliente (= tenant). RLS: visibile solo il tenant del contesto. */
export const tenant = pgTable(
  'tenant',
  {
    id: id(),
    ragioneSociale: text('ragione_sociale').notNull(),
    piva: text('piva'),
    codiceFiscale: text('codice_fiscale'),
    tipologiaAttivita: text('tipologia_attivita'),
    /** Piano commerciale (F-013): funzioni e limiti in `CONFIG_PIANI` di `@haccp/shared` (Q-203). */
    piano: text('piano').notNull().default('base'),
    /** Eccezioni per azienda: `{ "<funzione>": true | false }` (`schemaFeatureFlags`). */
    featureFlags: jsonb('feature_flags').notNull().default({}),
    stato: statoTenant('stato').notNull().default('prova'),
    logoFileId: uuid('logo_file_id'),
    /**
     * F-236: ruoli per cui l'accesso con email e password richiede anche il codice inviato via
     * email. Vuoto = nessuno (scelta dell'Amministratore, nessun obbligo di default).
     */
    ruoliVerificaEmail: text('ruoli_verifica_email')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  // Stessi valori di `PIANI` e `RUOLI` in `@haccp/shared`.
  (t) => [
    check('tenant_piano', sql`${t.piano} IN ('base', 'pro', 'enterprise')`),
    check(
      'tenant_ruoli_verifica_email',
      sql`${t.ruoliVerificaEmail} <@ ARRAY['admin', 'responsabile_haccp', 'dipendente', 'consulente', 'auditor']::text[]`,
    ),
  ],
);

export const sede = pgTable(
  'sede',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    indirizzo: text('indirizzo'),
    comune: text('comune'),
    provincia: text('provincia'),
    cap: text('cap'),
    numeroRegistrazione: text('numero_registrazione'),
    telefono: text('telefono'),
    archiviataIl: timestamp('archiviata_il', { withTimezone: true }),
    /** F-030 (Q-007): oltre questi minuti tra esecuzione e invio è un inserimento tardivo. */
    sogliaTardivaMinuti: integer('soglia_tardiva_minuti'),
    /**
     * F-031 (Q-006): minuti dalla ricezione entro cui chi registra può correggere. Nessun
     * default: vuota ⇒ ogni correzione richiede il flag `A`.
     */
    finestraCorrezioneMinuti: integer('finestra_correzione_minuti'),
    /** F-042: immagine con le postazioni del controllo infestanti (tabella `file`). */
    planimetriaInfestantiFileId: uuid('planimetria_infestanti_file_id'),
    /** F-148: giorni del periodo proposto dalla modalità ispezione (vuoto: predefinito dell'app). */
    giorniIspezione: integer('giorni_ispezione'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('sede_tenant_id_id_key').on(t.tenantId, t.id),
    check(
      'sede_giorni_ispezione_check',
      sql`${t.giorniIspezione} IS NULL OR ${t.giorniIspezione} BETWEEN 1 AND 730`,
    ),
  ],
);

/**
 * Locali/aree di una sede (F-018: cucina, magazzino, sala…), ordinabili; si archiviano, non si
 * cancellano. RLS: tenant + sede in ambito.
 */
export const locale = pgTable(
  'locale',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    nome: text('nome').notNull(),
    ordine: integer('ordine').notNull().default(0),
    archiviatoIl: timestamp('archiviato_il', { withTimezone: true }),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('locale_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'locale_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    index('locale_sede_idx').on(t.tenantId, t.sedeId, t.ordine),
  ],
);

/**
 * Attrezzature di una sede (F-047): frigoriferi, friggitrici, abbattitori… con un QR proprio
 * (scheda) e collegabili ai punti di controllo. Si disattivano, non si cancellano.
 */
export const attrezzatura = pgTable(
  'attrezzatura',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    localeId: uuid('locale_id'),
    nome: text('nome').notNull(),
    tipo: text('tipo'),
    marcaModello: text('marca_modello'),
    matricola: text('matricola'),
    qrToken: text('qr_token')
      .notNull()
      .unique()
      .default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`),
    attiva: boolean('attiva').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('attrezzatura_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'attrezzatura_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'attrezzatura_locale_fk',
      columns: [t.tenantId, t.localeId],
      foreignColumns: [locale.tenantId, locale.id],
    }),
    index('attrezzatura_sede_idx').on(t.tenantId, t.sedeId),
  ],
);

/**
 * Modelli di registro del tenant (F-026). I campi stanno in `modello_registro_versione`
 * (immutabile): ogni modifica ne crea una nuova, le registrazioni puntano a quella compilata.
 */
export const modelloRegistro = pgTable(
  'modello_registro',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    tipo: text('tipo').notNull(),
    nome: text('nome').notNull(),
    /** Codice del template di sistema da cui è stato copiato, se c'è. */
    template: text('template'),
    versioneCorrente: integer('versione_corrente').notNull().default(1),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('modello_registro_tenant_id_id_key').on(t.tenantId, t.id),
    index('modello_registro_tenant_idx').on(t.tenantId),
  ],
);

export const modelloRegistroVersione = pgTable(
  'modello_registro_versione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    modelloId: uuid('modello_id').notNull(),
    versione: integer('versione').notNull(),
    campi: jsonb('campi').notNull(),
    creataDa: uuid('creata_da').references(() => utente.id),
    creataIl: timestamp('creata_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('modello_registro_versione_key').on(t.modelloId, t.versione),
    unique('modello_registro_versione_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'modello_registro_versione_modello_fk',
      columns: [t.tenantId, t.modelloId],
      foreignColumns: [modelloRegistro.tenantId, modelloRegistro.id],
    }),
    index('modello_registro_versione_creata_da_idx').on(t.creataDa),
    check('modello_registro_versione_positiva', sql`${t.versione} > 0`),
  ],
);

/**
 * F-050 (Q-019): gravità delle non conformità definite dall'azienda (nessun elenco imposto).
 * Non si cancellano: una gravità tolta dall'elenco resta `attiva = false` per le NC esistenti.
 */
export const gravitaNc = pgTable(
  'gravita_nc',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    ordine: integer('ordine').notNull(),
    colore: text('colore').notNull(),
    attiva: boolean('attiva').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('gravita_nc_tenant_id_id_key').on(t.tenantId, t.id),
    index('gravita_nc_tenant_idx').on(t.tenantId, t.ordine),
    check('gravita_nc_colore', sql`${t.colore} IN ('giallo', 'rosso')`),
  ],
);

/**
 * Punto di controllo di una sede (F-028): cosa si controlla (modello), dove (locale) e con
 * quali limiti e frequenza, **senza valori di default** (Q-008). `configurato` è calcolato
 * dall'api (frequenza + limiti dei campi numerici obbligatori).
 */
export const puntoControllo = pgTable(
  'punto_controllo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    localeId: uuid('locale_id'),
    modelloId: uuid('modello_id').notNull(),
    /** Attrezzatura collegata (F-047), della stessa sede. */
    attrezzaturaId: uuid('attrezzatura_id'),
    nome: text('nome').notNull(),
    qrToken: text('qr_token')
      .notNull()
      .unique()
      .default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`),
    limiti: jsonb('limiti').notNull().default({}),
    frequenza: jsonb('frequenza'),
    apreNcAuto: boolean('apre_nc_auto').notNull().default(false),
    /** F-221: chi compila deve indicare lo strumento di misura usato. */
    strumentoObbligatorio: boolean('strumento_obbligatorio').notNull().default(false),
    /** Gravità della NC automatica (F-050). */
    gravitaNcId: uuid('gravita_nc_id'),
    azioniCorrettive: text('azioni_correttive')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    puntoCriticoCodice: text('punto_critico_codice'),
    attivo: boolean('attivo').notNull().default(true),
    configurato: boolean('configurato').notNull().default(false),
    /**
     * F-039: limiti/frequenza sono valori di ESEMPIO (dati demo), da mostrare come tali finché
     * il consulente HACCP non li modifica.
     */
    valoriEsempio: boolean('valori_esempio').notNull().default(false),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('punto_controllo_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'punto_controllo_attrezzatura_fk',
      columns: [t.tenantId, t.attrezzaturaId],
      foreignColumns: [attrezzatura.tenantId, attrezzatura.id],
    }),
    foreignKey({
      name: 'punto_controllo_gravita_fk',
      columns: [t.tenantId, t.gravitaNcId],
      foreignColumns: [gravitaNc.tenantId, gravitaNc.id],
    }),
    foreignKey({
      name: 'punto_controllo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'punto_controllo_locale_fk',
      columns: [t.tenantId, t.localeId],
      foreignColumns: [locale.tenantId, locale.id],
    }),
    foreignKey({
      name: 'punto_controllo_modello_fk',
      columns: [t.tenantId, t.modelloId],
      foreignColumns: [modelloRegistro.tenantId, modelloRegistro.id],
    }),
    index('punto_controllo_sede_idx').on(t.tenantId, t.sedeId),
  ],
);

/**
 * Controlli attesi (F-029): una riga per finestra di un punto di controllo ricorrente, generata
 * dalla pianificazione (api alla modifica del punto, job del worker ogni ora). Stati: `atteso`,
 * `eseguito` (F-030), `mancato` (finestra chiusa senza registrazione), `annullato` (frequenza
 * cambiata o punto disattivato prima dell'inizio).
 */
export const controlloAtteso = pgTable(
  'controllo_atteso',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    puntoControlloId: uuid('punto_controllo_id').notNull(),
    finestraInizio: timestamp('finestra_inizio', { withTimezone: true }).notNull(),
    finestraFine: timestamp('finestra_fine', { withTimezone: true }).notNull(),
    stato: text('stato').notNull().default('atteso'),
    registrazioneId: uuid('registrazione_id'),
    /** F-161: avviso `controllo.in_scadenza` già inviato per questa finestra. */
    avvisatoInScadenza: boolean('avvisato_in_scadenza').notNull().default(false),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('controllo_atteso_punto_inizio_key').on(t.puntoControlloId, t.finestraInizio),
    unique('controllo_atteso_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'controllo_atteso_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'controllo_atteso_punto_fk',
      columns: [t.tenantId, t.puntoControlloId],
      foreignColumns: [puntoControllo.tenantId, puntoControllo.id],
    }),
    index('controllo_atteso_sede_finestra_idx').on(t.tenantId, t.sedeId, t.finestraInizio),
    index('controllo_atteso_stato_fine_idx').on(t.stato, t.finestraFine),
    check(
      'controllo_atteso_stato',
      sql`${t.stato} IN ('atteso', 'eseguito', 'mancato', 'annullato')`,
    ),
    check('controllo_atteso_finestra', sql`${t.finestraFine} > ${t.finestraInizio}`),
  ],
);

/**
 * Registrazione di un controllo (F-030). Immutabile: `app_user` può solo inserire e leggere, un
 * trigger rifiuta modifiche e cancellazioni e calcola `hash` sul contenuto. Le correzioni
 * (F-031) sono nuove righe con `sostituisce_id`. `id` arriva dal client (idempotenza).
 */
export const registrazione = pgTable(
  'registrazione',
  {
    id: uuid('id').primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    puntoControlloId: uuid('punto_controllo_id').notNull(),
    modelloId: uuid('modello_id').notNull(),
    modelloVersione: integer('modello_versione').notNull(),
    controlloAttesoId: uuid('controllo_atteso_id'),
    eseguitaIl: timestamp('eseguita_il', { withTimezone: true }).notNull(),
    ricevutaIl: timestamp('ricevuta_il', { withTimezone: true }).notNull().defaultNow(),
    eseguitaDa: uuid('eseguita_da')
      .notNull()
      .references(() => utente.id),
    dispositivoId: uuid('dispositivo_id'),
    valori: jsonb('valori').notNull(),
    esito: text('esito').notNull(),
    campiFuoriLimite: text('campi_fuori_limite')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    azioneCorrettiva: text('azione_correttiva'),
    note: text('note'),
    tardiva: boolean('tardiva').notNull().default(false),
    motivoRitardo: text('motivo_ritardo'),
    offline: boolean('offline').notNull().default(false),
    versione: integer('versione').notNull().default(1),
    sostituisceId: uuid('sostituisce_id'),
    motivoCorrezione: text('motivo_correzione'),
    firmaId: uuid('firma_id'),
    /**
     * F-221: strumento di misura usato (FK composta `(tenant_id, strumento_id)` nella migrazione
     * 0119; nell'hash solo se presente, così quelli già calcolati restano validi).
     */
    strumentoId: uuid('strumento_id'),
    hash: text('hash').notNull().default(''),
  },
  (t) => [
    unique('registrazione_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'registrazione_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'registrazione_punto_fk',
      columns: [t.tenantId, t.puntoControlloId],
      foreignColumns: [puntoControllo.tenantId, puntoControllo.id],
    }),
    foreignKey({
      name: 'registrazione_controllo_fk',
      columns: [t.tenantId, t.controlloAttesoId],
      foreignColumns: [controlloAtteso.tenantId, controlloAtteso.id],
    }),
    foreignKey({
      name: 'registrazione_sostituisce_fk',
      columns: [t.tenantId, t.sostituisceId],
      foreignColumns: [t.tenantId, t.id],
    }),
    index('registrazione_sede_eseguita_idx').on(t.tenantId, t.sedeId, t.eseguitaIl),
    index('registrazione_punto_idx').on(t.puntoControlloId, t.eseguitaIl),
    index('registrazione_eseguita_da_idx').on(t.eseguitaDa),
    // F-031: una versione si corregge una sola volta (la catena resta lineare).
    unique('registrazione_sostituisce_unica').on(t.sostituisceId),
    check(
      'registrazione_correzione_motivata',
      sql`${t.sostituisceId} IS NULL OR ${t.motivoCorrezione} IS NOT NULL`,
    ),
    check(
      'registrazione_esito',
      sql`${t.esito} IN ('conforme', 'non_conforme', 'non_applicabile', 'senza_limite')`,
    ),
    check(
      'registrazione_azione_se_fuori',
      sql`${t.esito} <> 'non_conforme' OR ${t.azioneCorrettiva} IS NOT NULL`,
    ),
  ],
);

/** Utente globale (una persona può appartenere a più aziende). Nessuna RLS. */
export const utente = pgTable('utente', {
  id: id(),
  email: citext('email').notNull().unique(),
  nome: text('nome'),
  cognome: text('cognome'),
  /** Richiesto da Better Auth (`user.image`); non usato dall'interfaccia. */
  immagine: text('immagine'),
  emailVerificata: boolean('email_verificata').notNull().default(false),
  stato: statoUtente('stato').notNull().default('attivo'),
  /** F-277: quando ha finito o saltato il giro guidato iniziale; `null` = deve ancora partire. */
  giroInizialeIl: timestamp('giro_iniziale_il', { withTimezone: true }),
  creatoIl: creatoIl(),
  aggiornatoIl: aggiornatoIl(),
});

/**
 * File caricati (F-012). Il contenuto sta nello storage S3 (`chiave_storage`); qui metadati e
 * SHA-256 verificato dal server. Upload in due fasi: la riga nasce `in_attesa` con i valori
 * dichiarati e diventa `caricato` solo dopo che il server ha riletto l'oggetto e controllato
 * dimensione, SHA-256 e tipo (magic bytes). `funzionalita` decide i permessi di lettura e
 * scrittura (docs/08); `sede_id` null = file aziendale. RLS: tenant + sede se presente.
 */
export const file = pgTable(
  'file',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    funzionalita: text('funzionalita').notNull(),
    chiaveStorage: text('chiave_storage').notNull().unique(),
    nomeOriginale: text('nome_originale').notNull(),
    mime: text('mime').notNull(),
    dimensione: bigint('dimensione', { mode: 'number' }).notNull(),
    sha256: text('sha256').notNull(),
    stato: text('stato').notNull().default('in_attesa'),
    statoScansione: text('stato_scansione').notNull().default('n/d'),
    caricatoDa: uuid('caricato_da')
      .notNull()
      .references(() => utente.id),
    caricatoIl: timestamp('caricato_il', { withTimezone: true }),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('file_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'file_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    index('file_tenant_id_idx').on(t.tenantId),
    index('file_caricato_da_idx').on(t.caricatoDa),
    check('file_stato', sql`${t.stato} IN ('in_attesa', 'caricato')`),
    // F-100: `in_attesa` dalla conferma all'esito della scansione, `errore` se non si è conclusa.
    check(
      'file_stato_scansione',
      sql`${t.statoScansione} IN ('n/d', 'in_attesa', 'pulito', 'infetto', 'errore')`,
    ),
    check('file_dimensione', sql`${t.dimensione} > 0`),
    check('file_sha256', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** Collegamento di un file a un'entità di dominio (registrazione, NC, documento…). */
export const allegato = pgTable(
  'allegato',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    fileId: uuid('file_id').notNull(),
    entitaTipo: text('entita_tipo').notNull(),
    entitaId: uuid('entita_id').notNull(),
    didascalia: text('didascalia'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    foreignKey({
      name: 'allegato_file_fk',
      columns: [t.tenantId, t.fileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    index('allegato_entita_idx').on(t.tenantId, t.entitaTipo, t.entitaId),
    index('allegato_file_id_idx').on(t.fileId),
    index('allegato_creato_da_idx').on(t.creatoDa),
  ],
);

/*
 * Tabelle di Better Auth (docs/04 "Auth"), globali e senza RLS: le usa solo il modulo auth
 * dell'api, sempre filtrando per utente/token. Le proprietà JS sono mappate sui campi di
 * Better Auth in `apps/api/src/auth/auth.ts`.
 */

/**
 * Sessione su cookie. `token` è in chiaro perché Better Auth lo cerca per uguaglianza, ma il
 * cookie contiene `token.firma` (HMAC con AUTH_SECRET): il solo dump del DB non basta a
 * impersonare un utente.
 */
export const sessione = pgTable(
  'sessione',
  {
    id: id(),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    scadeIl: timestamp('scade_il', { withTimezone: true }).notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    /** F-022: sessione aperta con il PIN su un dispositivo condiviso (solo la sua sede). */
    dispositivoId: uuid('dispositivo_id'),
    /** F-022: ultima richiesta della sessione da dispositivo (timeout di inattività). */
    ultimaAttivitaIl: timestamp('ultima_attivita_il', { withTimezone: true }),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    index('sessione_utente_id_idx').on(t.utenteId),
    index('sessione_dispositivo_idx').on(t.dispositivoId),
  ],
);

/** Credenziali per provider (`credential` = email/password con hash argon2id). */
export const accountAuth = pgTable(
  'account_auth',
  {
    id: id(),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    provider: text('provider').notNull(),
    passwordHash: text('password_hash'),
    // Campi dei provider OAuth/OIDC (SSO, F-111): vuoti per email/password.
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenScadeIl: timestamp('access_token_scade_il', { withTimezone: true }),
    refreshTokenScadeIl: timestamp('refresh_token_scade_il', { withTimezone: true }),
    scope: text('scope'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('account_auth_provider_account_id_key').on(t.provider, t.accountId),
    index('account_auth_utente_id_idx').on(t.utenteId),
  ],
);

/** Token di verifica email / reset password / magic link (F-010). */
export const verificaAuth = pgTable(
  'verifica_auth',
  {
    id: id(),
    identificatore: text('identificatore').notNull(),
    valore: text('valore').notNull(),
    scadeIl: timestamp('scade_il', { withTimezone: true }).notNull(),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [index('verifica_auth_identificatore_idx').on(t.identificatore)],
);

export const membership = pgTable(
  'membership',
  {
    id: id(),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ruolo: ruoloMembership('ruolo').notNull(),
    stato: statoMembership('stato').notNull().default('invitato'),
    tutteLeSedi: boolean('tutte_le_sedi').notNull().default(false),
    validoDal: timestamp('valido_dal', { withTimezone: true }).notNull().defaultNow(),
    validoAl: timestamp('valido_al', { withTimezone: true }),
    /** F-022: PIN operatore (argon2id) per il dispositivo condiviso, tentativi e blocco. */
    pinHash: text('pin_hash'),
    pinTentativi: integer('pin_tentativi').notNull().default(0),
    pinBloccatoFino: timestamp('pin_bloccato_fino', { withTimezone: true }),
    invitatoDa: uuid('invitato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('membership_utente_id_tenant_id_key').on(t.utenteId, t.tenantId),
    unique('membership_tenant_id_id_key').on(t.tenantId, t.id),
    index('membership_invitato_da_idx').on(t.invitatoDa),
    check('membership_auditor_scadenza', sql`${t.ruolo} <> 'auditor' OR ${t.validoAl} IS NOT NULL`),
    check('membership_validita', sql`${t.validoAl} IS NULL OR ${t.validoAl} > ${t.validoDal}`),
  ],
);

/** Sedi consentite a una membership con `tutte_le_sedi = false`. FK composte: stesso tenant. */
export const membershipSede = pgTable(
  'membership_sede',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    membershipId: uuid('membership_id').notNull(),
    sedeId: uuid('sede_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.membershipId, t.sedeId] }),
    foreignKey({
      name: 'membership_sede_membership_fk',
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [membership.tenantId, membership.id],
    }),
    foreignKey({
      name: 'membership_sede_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    index('membership_sede_tenant_sede_idx').on(t.tenantId, t.sedeId),
  ],
);

/*
 * Audit log append-only (docs/09 parte B). `il`, `progressivo`, `hash_prec` e `hash` li
 * imposta il trigger `audit_log_catena` (migrazione `0007_audit_log.sql`): l'applicazione
 * scrive solo con `audit()` di `audit.ts`. `app_user` ha solo INSERT/SELECT.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    /** Posizione nella catena del tenant (1, 2, 3…): l'ordine di `id` può differire sotto concorrenza. */
    progressivo: bigint('progressivo', { mode: 'number' }).notNull(),
    sedeId: uuid('sede_id'),
    il: timestamp('il', { withTimezone: true }).notNull().defaultNow(),
    utenteId: uuid('utente_id').references(() => utente.id),
    /** Chi ha agito: `utente` (con `utente_id`) o `sistema` (job del worker, `utente_id` nullo; F-127). */
    attore: text('attore').notNull().default('utente'),
    /** Tablet condiviso (F-022): FK aggiunta quando esisterà la tabella `dispositivo`. */
    dispositivoId: uuid('dispositivo_id'),
    azione: text('azione').notNull(),
    entitaTipo: text('entita_tipo').notNull(),
    entitaId: uuid('entita_id'),
    prima: jsonb('prima'),
    dopo: jsonb('dopo'),
    motivo: text('motivo'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    requestId: text('request_id'),
    hashPrec: text('hash_prec'),
    hash: text('hash').notNull(),
  },
  (t) => [
    unique('audit_log_tenant_id_progressivo_key').on(t.tenantId, t.progressivo),
    check(
      'audit_log_attore',
      sql`(${t.attore} = 'utente' AND ${t.utenteId} IS NOT NULL) OR (${t.attore} = 'sistema' AND ${t.utenteId} IS NULL)`,
    ),
    foreignKey({
      name: 'audit_log_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    index('audit_log_tenant_il_idx').on(t.tenantId, t.il.desc()),
    index('audit_log_tenant_entita_idx').on(t.tenantId, t.entitaTipo, t.entitaId),
    index('audit_log_utente_id_idx').on(t.utenteId),
  ],
);

/**
 * Testa della catena di ogni tenant (ultimo progressivo e hash). La aggiorna solo il trigger
 * di `audit_log` (SECURITY DEFINER): `app_user` non ha alcun GRANT. Permette di concatenare
 * anche a chi, per ambito sede, non vede tutte le righe e di rilevare la coda cancellata.
 */
export const auditCatena = pgTable('audit_catena', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenant.id),
  progressivo: bigint('progressivo', { mode: 'number' }).notNull(),
  hash: text('hash').notNull(),
});

/*
 * Eventi di accesso (registrazione, login riuscito/fallito, logout), che non appartengono a un
 * tenant: catena hash di piattaforma unica, separata da quelle dei tenant. `il`, `progressivo`,
 * `hash_prec` e `hash` li imposta il trigger `audit_accessi_catena` (migrazione
 * `0009_audit_accessi.sql`); l'applicazione scrive con `auditAccesso()`. `app_user` ha solo
 * INSERT: la consultazione è della piattaforma. L'email si registra solo per i tentativi falliti.
 */
export const auditAccessi = pgTable(
  'audit_accessi',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    progressivo: bigint('progressivo', { mode: 'number' }).notNull().unique(),
    il: timestamp('il', { withTimezone: true }).notNull().defaultNow(),
    utenteId: uuid('utente_id').references(() => utente.id),
    azione: text('azione').notNull(),
    email: citext('email'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    requestId: text('request_id'),
    /**
     * Operatore della piattaforma che ha eseguito un intervento assistito: reset della 2FA TOTP
     * (F-130, storico) o sblocco del codice via email (F-236).
     */
    operatore: text('operatore'),
    hashPrec: text('hash_prec'),
    hash: text('hash').notNull(),
  },
  (t) => [
    check(
      'audit_accessi_azione',
      sql`${t.azione} IN ('registrazione', 'login', 'login_fallito', 'logout', 'reset_password', 'due_fattori_attivata', 'due_fattori_disattivata', 'due_fattori_fallito', 'due_fattori_codici_rigenerati', 'due_fattori_reset', 'login_pin', 'login_pin_fallito', 'codice_email_inviato', 'codice_email_verificato', 'codice_email_fallito', 'codice_email_bloccato', 'codice_email_sbloccato')`,
    ),
    check(
      'audit_accessi_operatore',
      sql`${t.operatore} IS NULL OR ${t.azione} IN ('due_fattori_reset', 'codice_email_sbloccato')`,
    ),
    check('audit_accessi_email', sql`${t.email} IS NULL OR ${t.azione} = 'login_fallito'`),
    index('audit_accessi_il_idx').on(t.il.desc()),
    index('audit_accessi_utente_id_idx').on(t.utenteId),
  ],
);

/** Testa della catena degli accessi (una sola riga), aggiornata solo dal trigger. */
export const auditAccessiTesta = pgTable(
  'audit_accessi_testa',
  {
    unica: boolean('unica').primaryKey().default(true),
    progressivo: bigint('progressivo', { mode: 'number' }).notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [check('audit_accessi_testa_unica', sql`${t.unica}`)],
);

/** F-051: contatore del codice `NC-AAAA-NNNN` per tenant e anno (incremento atomico). */
export const ncContatore = pgTable(
  'nc_contatore',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    anno: integer('anno').notNull(),
    ultimo: integer('ultimo').notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.anno] })],
);

/**
 * F-051: non conformità. Stati `aperta → in_trattamento → in_verifica → chiusa` (+ `annullata`)
 * secondo la macchina a stati di `@haccp/shared`; ogni passaggio in `nc_evento`.
 */
export const nonConformita = pgTable(
  'non_conformita',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    codice: text('codice').notNull(),
    origine: text('origine').notNull(),
    registrazioneId: uuid('registrazione_id'),
    puntoControlloId: uuid('punto_controllo_id'),
    titolo: text('titolo').notNull(),
    descrizione: text('descrizione'),
    rilevataIl: timestamp('rilevata_il', { withTimezone: true }).notNull(),
    rilevataDa: uuid('rilevata_da')
      .notNull()
      .references(() => utente.id),
    gravitaId: uuid('gravita_id'),
    responsabileId: uuid('responsabile_id').references(() => utente.id),
    stato: text('stato').notNull().default('aperta'),
    azioneImmediata: text('azione_immediata'),
    causa: text('causa'),
    azioneCorrettiva: text('azione_correttiva'),
    scadenzaAzione: date('scadenza_azione'),
    esitoVerifica: text('esito_verifica'),
    verificataDa: uuid('verificata_da').references(() => utente.id),
    verificataIl: timestamp('verificata_il', { withTimezone: true }),
    chiusaIl: timestamp('chiusa_il', { withTimezone: true }),
    firmaChiusuraId: uuid('firma_chiusura_id'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('non_conformita_tenant_id_id_key').on(t.tenantId, t.id),
    unique('non_conformita_codice_key').on(t.tenantId, t.codice),
    // F-052: al massimo una NC per registrazione (idempotenza della NC automatica).
    unique('non_conformita_registrazione_key').on(t.registrazioneId),
    foreignKey({
      name: 'non_conformita_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'non_conformita_registrazione_fk',
      columns: [t.tenantId, t.registrazioneId],
      foreignColumns: [registrazione.tenantId, registrazione.id],
    }),
    foreignKey({
      name: 'non_conformita_punto_fk',
      columns: [t.tenantId, t.puntoControlloId],
      foreignColumns: [puntoControllo.tenantId, puntoControllo.id],
    }),
    foreignKey({
      name: 'non_conformita_gravita_fk',
      columns: [t.tenantId, t.gravitaId],
      foreignColumns: [gravitaNc.tenantId, gravitaNc.id],
    }),
    index('non_conformita_stato_idx').on(t.tenantId, t.sedeId, t.stato),
    check(
      'non_conformita_stato',
      sql`${t.stato} IN ('aperta', 'in_trattamento', 'in_verifica', 'chiusa', 'annullata')`,
    ),
    check('non_conformita_origine', sql`${t.origine} IN ('automatica', 'manuale', 'audit')`),
    check(
      'non_conformita_esito_verifica',
      sql`${t.esitoVerifica} IS NULL OR ${t.esitoVerifica} IN ('efficace', 'non_efficace')`,
    ),
  ],
);

/** F-051: storico leggibile della NC (append-only). */
export const ncEvento = pgTable(
  'nc_evento',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    ncId: uuid('nc_id').notNull(),
    tipo: text('tipo').notNull(),
    dati: jsonb('dati').notNull().default({}),
    utenteId: uuid('utente_id').references(() => utente.id),
    il: timestamp('il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'nc_evento_nc_fk',
      columns: [t.tenantId, t.ncId],
      foreignColumns: [nonConformita.tenantId, nonConformita.id],
    }),
    index('nc_evento_nc_idx').on(t.ncId, t.id),
    check(
      'nc_evento_tipo',
      sql`${t.tipo} IN ('creata', 'stato', 'assegnata', 'modificata', 'commento', 'allegato')`,
    ),
  ],
);

/**
 * F-035 (Q-016): firma elettronica semplice, append-only. `hash_contenuto` è lo SHA-256 del
 * JSON canonico dell'entità firmata: se il contenuto cambia, la verifica fallisce.
 */
export const firma = pgTable(
  'firma',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    entitaTipo: text('entita_tipo').notNull(),
    entitaId: uuid('entita_id').notNull(),
    azione: text('azione').notNull(),
    hashContenuto: text('hash_contenuto').notNull(),
    firmataIl: timestamp('firmata_il', { withTimezone: true }).notNull().defaultNow(),
    metodo: text('metodo').notNull(),
    immagineFileId: uuid('immagine_file_id'),
    ip: text('ip'),
    userAgent: text('user_agent'),
  },
  (t) => [
    unique('firma_tenant_id_id_key').on(t.tenantId, t.id),
    index('firma_entita_idx').on(t.tenantId, t.entitaTipo, t.entitaId),
    check('firma_azione', sql`${t.azione} IN ('approva', 'rifiuta', 'chiude', 'conferma')`),
    check('firma_metodo', sql`${t.metodo} IN ('conferma_autenticata', 'grafometrica')`),
    foreignKey({
      name: 'firma_immagine_fk',
      columns: [t.tenantId, t.immagineFileId],
      foreignColumns: [file.tenantId, file.id],
    }),
  ],
);

/**
 * F-020: inviti a un'azienda. Il token è monouso e a scadenza; nel DB solo il suo SHA-256.
 * Accettato ⇒ membership attiva con ruolo e sedi dell'invito.
 */
export const invito = pgTable(
  'invito',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    email: citext('email').notNull(),
    ruolo: ruoloMembership('ruolo').notNull(),
    tutteLeSedi: boolean('tutte_le_sedi').notNull().default(false),
    sedi: uuid('sedi')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    tokenHash: text('token_hash').notNull().unique(),
    /** F-024: fine dell'accesso (obbligatoria per l'Auditor), riportata sulla membership. */
    validoAl: timestamp('valido_al', { withTimezone: true }),
    scadeIl: timestamp('scade_il', { withTimezone: true }).notNull(),
    invitatoDa: uuid('invitato_da')
      .notNull()
      .references(() => utente.id),
    accettatoIl: timestamp('accettato_il', { withTimezone: true }),
    accettatoDa: uuid('accettato_da').references(() => utente.id),
    revocatoIl: timestamp('revocato_il', { withTimezone: true }),
    creatoIl: creatoIl(),
  },
  (t) => [
    check('invito_auditor_scadenza', sql`${t.ruolo} <> 'auditor' OR ${t.validoAl} IS NOT NULL`),
    unique('invito_tenant_id_id_key').on(t.tenantId, t.id),
    index('invito_tenant_email_idx').on(t.tenantId, t.email),
  ],
);

/** F-055: categorie dei documenti (configurabili: preavviso e approvazione, nessun default). */
export const categoriaDocumento = pgTable(
  'categoria_documento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    richiedeApprovazione: boolean('richiede_approvazione').notNull().default(false),
    preavvisoScadenzaGiorni: integer('preavviso_scadenza_giorni'),
    /** docs/08: il Dipendente vede solo le categorie visibili ai dipendenti. */
    visibileDipendenti: boolean('visibile_dipendenti').notNull().default(false),
    attiva: boolean('attiva').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('categoria_documento_tenant_id_id_key').on(t.tenantId, t.id),
    check(
      'categoria_documento_preavviso',
      sql`${t.preavvisoScadenzaGiorni} IS NULL OR ${t.preavvisoScadenzaGiorni} BETWEEN 1 AND 365`,
    ),
  ],
);

/** F-055: documenti aziendali (`sede_id` nullo) o di una sede. */
export const documento = pgTable(
  'documento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    categoriaId: uuid('categoria_id').notNull(),
    titolo: text('titolo').notNull(),
    descrizione: text('descrizione'),
    scadenza: date('scadenza'),
    versioneCorrenteId: uuid('versione_corrente_id'),
    stato: text('stato').notNull().default('attivo'),
    /** F-232: documento di un fornitore (scheda tecnica, dichiarazione allergeni…). */
    fornitoreId: uuid('fornitore_id'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('documento_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'documento_fornitore_fk',
      columns: [t.tenantId, t.fornitoreId],
      foreignColumns: [fornitore.tenantId, fornitore.id],
    }),
    index('documento_fornitore_idx').on(t.tenantId, t.fornitoreId),
    foreignKey({
      name: 'documento_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'documento_categoria_fk',
      columns: [t.tenantId, t.categoriaId],
      foreignColumns: [categoriaDocumento.tenantId, categoriaDocumento.id],
    }),
    index('documento_scadenza_idx').on(t.tenantId, t.scadenza),
    check('documento_stato', sql`${t.stato} IN ('attivo', 'archiviato')`),
  ],
);

/** F-055/F-056: versioni di un documento (mai eliminate). */
export const documentoVersione = pgTable(
  'documento_versione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    documentoId: uuid('documento_id').notNull(),
    numero: integer('numero').notNull(),
    fileId: uuid('file_id').notNull(),
    note: text('note'),
    caricataDa: uuid('caricata_da')
      .notNull()
      .references(() => utente.id),
    caricataIl: timestamp('caricata_il', { withTimezone: true }).notNull().defaultNow(),
    stato: text('stato').notNull(),
    approvataDa: uuid('approvata_da').references(() => utente.id),
    approvataIl: timestamp('approvata_il', { withTimezone: true }),
    notaRifiuto: text('nota_rifiuto'),
    firmaId: uuid('firma_id'),
  },
  (t) => [
    unique('documento_versione_tenant_id_id_key').on(t.tenantId, t.id),
    unique('documento_versione_numero_key').on(t.documentoId, t.numero),
    foreignKey({
      name: 'documento_versione_documento_fk',
      columns: [t.tenantId, t.documentoId],
      foreignColumns: [documento.tenantId, documento.id],
    }),
    foreignKey({
      name: 'documento_versione_file_fk',
      columns: [t.tenantId, t.fileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    check('documento_versione_stato', sql`${t.stato} IN ('bozza', 'approvata', 'rifiutata')`),
  ],
);

/** F-038: anagrafica semplice dei fornitori (aziendale, nessuna qualifica: Q-012). */
export const fornitore = pgTable(
  'fornitore',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ragioneSociale: text('ragione_sociale').notNull(),
    partitaIva: text('partita_iva'),
    categorie: text('categorie')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** `{referente?, telefono?, email?}` */
    contatti: jsonb('contatti').notNull().default({}),
    note: text('note'),
    attivo: boolean('attivo').notNull().default(true),
    // F-232: anagrafica ampliata (docs/ricerche/F-232-qualifica-fornitori.md, "Estensione").
    /** Tipo di fornitore, da `qualifica_fornitori_config.tipi_fornitore` (testo libero). */
    tipo: text('tipo'),
    indirizzo: text('indirizzo'),
    /** Stabilimento di provenienza, se diverso dalla sede. */
    stabilimento: text('stabilimento'),
    /** Numero di registrazione (Reg. CE 852/2004) e/o di riconoscimento (Reg. CE 853/2004). */
    numeroRegistrazione: text('numero_registrazione'),
    numeroRiconoscimento: text('numero_riconoscimento'),
    numeroVerificatoIl: date('numero_verificato_il', { mode: 'string' }),
    numeroVerificatoDove: text('numero_verificato_dove'),
    origineAnimale: boolean('origine_animale').notNull().default(false),
    /** `proprio` | `vettore` (nullo = non indicato). */
    trasporto: text('trasporto'),
    temperaturaControllata: boolean('temperatura_controllata'),
    /** Piccoli acquisti occasionali con scontrino (GDO, vicinato). */
    acquistoOccasionale: boolean('acquisto_occasionale').notNull().default(false),
    /**
     * F-232: stato di qualifica deciso dall'azienda (nullo = mai valutato). Cambia solo con una
     * valutazione motivata (`valutazione_fornitore`).
     */
    statoQualifica: text('stato_qualifica'),
    statoQualificaIl: timestamp('stato_qualifica_il', { withTimezone: true }),
    prossimaRivalutazioneIl: date('prossima_rivalutazione_il', { mode: 'string' }),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('fornitore_tenant_id_id_key').on(t.tenantId, t.id),
    index('fornitore_nome_idx').on(t.tenantId, t.ragioneSociale),
    check(
      'fornitore_trasporto',
      sql`${t.trasporto} IS NULL OR ${t.trasporto} IN ('proprio', 'vettore')`,
    ),
    check(
      'fornitore_stato_qualifica',
      sql`${t.statoQualifica} IS NULL OR ${t.statoQualifica} IN ('da_valutare', 'qualificato', 'qualificato_con_riserva', 'sospeso', 'non_qualificato')`,
    ),
  ],
);

/**
 * F-041: voce del piano pulizie (superficie o attrezzatura, prodotto, metodo), ognuna con il suo
 * punto di controllo dal template "pulizia" (frequenza configurabile sul punto).
 */
export const vocePianoPulizie = pgTable(
  'voce_piano_pulizie',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    localeId: uuid('locale_id'),
    /** F-168: `pulizia` o `sanificazione` (registri distinti). */
    attivita: text('attivita').notNull().default('pulizia'),
    superficie: text('superficie').notNull(),
    prodotto: text('prodotto'),
    metodo: text('metodo'),
    /** F-225 (corsia B): prodotto dell'anagrafica (`prodotto` resta il testo libero storico). */
    prodottoId: uuid('prodotto_id'),
    /** F-225: come si verifica l'efficacia (es. controllo visivo), deciso dall'azienda. */
    verifica: text('verifica'),
    puntoControlloId: uuid('punto_controllo_id').notNull().unique(),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('voce_piano_pulizie_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'voce_piano_pulizie_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'voce_piano_pulizie_locale_fk',
      columns: [t.tenantId, t.localeId],
      foreignColumns: [locale.tenantId, locale.id],
    }),
    foreignKey({
      name: 'voce_piano_pulizie_punto_fk',
      columns: [t.tenantId, t.puntoControlloId],
      foreignColumns: [puntoControllo.tenantId, puntoControllo.id],
    }),
    check('voce_piano_pulizie_attivita', sql`${t.attivita} IN ('pulizia', 'sanificazione')`),
    foreignKey({
      name: 'voce_piano_pulizie_prodotto_fk',
      columns: [t.tenantId, t.prodottoId],
      foreignColumns: [prodottoPulizia.tenantId, prodottoPulizia.id],
    }),
    index('voce_piano_pulizie_prodotto_idx').on(t.tenantId, t.prodottoId),
  ],
);

/**
 * F-066 (docs/09): outbox delle notifiche, scritta nella stessa transazione dell'evento; il job
 * `notifiche-smista` risolve i destinatari (ruoli/utenti, ambito di sede) e la segna elaborata.
 */
export const notificaOutbox = pgTable(
  'notifica_outbox',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    evento: text('evento').notNull(),
    chiave: text('chiave').notNull(),
    titolo: text('titolo').notNull(),
    corpo: text('corpo'),
    link: text('link').notNull(),
    /** `{ruoli: string[], utenti: string[], escludi: string[]}` */
    destinatari: jsonb('destinatari').notNull(),
    creataIl: timestamp('creata_il', { withTimezone: true }).notNull().defaultNow(),
    elaborataIl: timestamp('elaborata_il', { withTimezone: true }),
  },
  (t) => [
    unique('notifica_outbox_tenant_id_id_key').on(t.tenantId, t.id),
    index('notifica_outbox_da_elaborare_idx')
      .on(t.tenantId, t.creataIl)
      .where(sql`elaborata_il IS NULL`),
  ],
);

/** F-066: notifica in-app di un utente; `chiave_dedup` evita i doppioni per utente. */
export const notifica = pgTable(
  'notifica',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    sedeId: uuid('sede_id'),
    evento: text('evento').notNull(),
    titolo: text('titolo').notNull(),
    corpo: text('corpo'),
    link: text('link').notNull(),
    chiaveDedup: text('chiave_dedup').notNull(),
    lettaIl: timestamp('letta_il', { withTimezone: true }),
    /** F-071: quando è entrata in un digest email (una volta sola). */
    inDigestIl: timestamp('in_digest_il', { withTimezone: true }),
    creataIl: timestamp('creata_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('notifica_tenant_id_id_key').on(t.tenantId, t.id),
    unique('notifica_utente_chiave_key').on(t.utenteId, t.chiaveDedup),
    index('notifica_utente_idx').on(t.tenantId, t.utenteId, t.creataIl),
  ],
);

/** F-019 (docs/05): addetti dell'azienda, con le sedi in cui lavorano e l'utente collegato. */
export const addetto = pgTable(
  'addetto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    utenteId: uuid('utente_id').references(() => utente.id),
    nome: text('nome').notNull(),
    cognome: text('cognome').notNull(),
    mansione: text('mansione'),
    attivo: boolean('attivo').notNull().default(true),
    dataCessazione: date('data_cessazione'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('addetto_tenant_id_id_key').on(t.tenantId, t.id),
    unique('addetto_utente_key').on(t.tenantId, t.utenteId),
    index('addetto_nome_idx').on(t.tenantId, t.cognome, t.nome),
  ],
);

export const addettoSede = pgTable(
  'addetto_sede',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    addettoId: uuid('addetto_id').notNull(),
    sedeId: uuid('sede_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.addettoId, t.sedeId] }),
    foreignKey({
      name: 'addetto_sede_addetto_fk',
      columns: [t.tenantId, t.addettoId],
      foreignColumns: [addetto.tenantId, addetto.id],
    }),
    foreignKey({
      name: 'addetto_sede_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
  ],
);

/** F-019: storico dei Responsabili HACCP, aziendale (`sede_id` nullo) o per sede. */
export const responsabileHaccp = pgTable(
  'responsabile_haccp',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    addettoId: uuid('addetto_id').notNull(),
    dal: date('dal').notNull(),
    al: date('al'),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('responsabile_haccp_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'responsabile_haccp_addetto_fk',
      columns: [t.tenantId, t.addettoId],
      foreignColumns: [addetto.tenantId, addetto.id],
    }),
    foreignKey({
      name: 'responsabile_haccp_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check('responsabile_haccp_periodo', sql`${t.al} IS NULL OR ${t.al} >= ${t.dal}`),
    index('responsabile_haccp_ambito_idx').on(t.tenantId, t.sedeId, t.dal),
  ],
);

/**
 * F-021 (docs/08): permesso di una membership su una funzionalità, per una sede o per tutte
 * (`sede_id` nullo). Sostituisce il default del ruolo, sempre entro il tetto del ruolo.
 */
export const permessoOverride = pgTable(
  'permesso_override',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    membershipId: uuid('membership_id').notNull(),
    sedeId: uuid('sede_id'),
    funzionalita: text('funzionalita').notNull(),
    livello: text('livello').notNull(),
    approvazione: boolean('approvazione').notNull().default(false),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('permesso_override_tenant_id_id_key').on(t.tenantId, t.id),
    unique('permesso_override_chiave')
      .on(t.membershipId, t.sedeId, t.funzionalita)
      .nullsNotDistinct(),
    foreignKey({
      name: 'permesso_override_membership_fk',
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [membership.tenantId, membership.id],
    }),
    foreignKey({
      name: 'permesso_override_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check(
      'permesso_override_livello',
      sql`${t.livello} IN ('nessuno', 'lettura', 'scrittura', 'gestione')`,
    ),
  ],
);

/**
 * F-022 (docs/05): tablet condiviso abbinato a una sede. Il codice di abbinamento (monouso, a
 * scadenza) e il token del dispositivo sono salvati solo come hash.
 */
export const dispositivo = pgTable(
  'dispositivo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    nome: text('nome').notNull(),
    codiceHash: text('codice_hash').unique(),
    codiceScadeIl: timestamp('codice_scade_il', { withTimezone: true }),
    tokenHash: text('token_hash').unique(),
    abbinatoIl: timestamp('abbinato_il', { withTimezone: true }),
    ultimoAccessoIl: timestamp('ultimo_accesso_il', { withTimezone: true }),
    revocatoIl: timestamp('revocato_il', { withTimezone: true }),
    /** Parametro tecnico: inattività dopo cui la sessione PIN si chiude (default ESEMPIO). */
    timeoutInattivitaSec: integer('timeout_inattivita_sec').notNull().default(600),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('dispositivo_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'dispositivo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check('dispositivo_timeout', sql`${t.timeoutInattivitaSec} BETWEEN 60 AND 86400`),
  ],
);

/**
 * F-048: piano di manutenzione di un'attrezzatura: ogni N giorni/settimane/mesi (nessun
 * default), prossima data, fornitore facoltativo. Si disattiva, non si cancella.
 */
export const manutenzionePiano = pgTable(
  'manutenzione_piano',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    attrezzaturaId: uuid('attrezzatura_id').notNull(),
    descrizione: text('descrizione').notNull(),
    /** `{ogni: number, unita: 'giorni' | 'settimane' | 'mesi'}` */
    frequenza: jsonb('frequenza').notNull(),
    prossimaIl: date('prossima_il', { mode: 'string' }).notNull(),
    /** F-157: giorni di preavviso per "in scadenza" (vuoto: solo scaduto). Nessun default. */
    preavvisoGiorni: integer('preavviso_giorni'),
    /** F-157: scadenza già notificata (una sola notifica per scadenza). */
    notificataScadenza: date('notificata_scadenza', { mode: 'string' }),
    fornitoreId: uuid('fornitore_id'),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('manutenzione_piano_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'manutenzione_piano_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'manutenzione_piano_attrezzatura_fk',
      columns: [t.tenantId, t.attrezzaturaId],
      foreignColumns: [attrezzatura.tenantId, attrezzatura.id],
    }),
    foreignKey({
      name: 'manutenzione_piano_fornitore_fk',
      columns: [t.tenantId, t.fornitoreId],
      foreignColumns: [fornitore.tenantId, fornitore.id],
    }),
    index('manutenzione_piano_prossima_idx').on(t.tenantId, t.prossimaIl),
    check(
      'manutenzione_piano_preavviso',
      sql`${t.preavvisoGiorni} IS NULL OR ${t.preavvisoGiorni} BETWEEN 1 AND 365`,
    ),
  ],
);

/** F-048: intervento programmato (da un piano) o straordinario su un'attrezzatura. */
export const manutenzioneIntervento = pgTable(
  'manutenzione_intervento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    attrezzaturaId: uuid('attrezzatura_id').notNull(),
    pianoId: uuid('piano_id'),
    tipo: text('tipo').notNull(),
    eseguitoIl: date('eseguito_il', { mode: 'string' }).notNull(),
    eseguitoDaTesto: text('eseguito_da_testo').notNull(),
    esito: text('esito').notNull(),
    note: text('note'),
    /** Id di file (funzionalità manutenzioni) della stessa sede. */
    allegati: uuid('allegati')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    ncId: uuid('nc_id'),
    registratoDa: uuid('registrato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('manutenzione_intervento_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'manutenzione_intervento_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'manutenzione_intervento_attrezzatura_fk',
      columns: [t.tenantId, t.attrezzaturaId],
      foreignColumns: [attrezzatura.tenantId, attrezzatura.id],
    }),
    foreignKey({
      name: 'manutenzione_intervento_piano_fk',
      columns: [t.tenantId, t.pianoId],
      foreignColumns: [manutenzionePiano.tenantId, manutenzionePiano.id],
    }),
    foreignKey({
      name: 'manutenzione_intervento_nc_fk',
      columns: [t.tenantId, t.ncId],
      foreignColumns: [nonConformita.tenantId, nonConformita.id],
    }),
    check('manutenzione_intervento_tipo', sql`${t.tipo} IN ('programmata', 'straordinaria')`),
    check('manutenzione_intervento_esito', sql`${t.esito} IN ('positivo', 'negativo')`),
    check(
      'manutenzione_intervento_piano',
      sql`(${t.tipo} = 'programmata') = (${t.pianoId} IS NOT NULL)`,
    ),
    index('manutenzione_intervento_attrezzatura_idx').on(
      t.tenantId,
      t.attrezzaturaId,
      t.eseguitoIl,
    ),
  ],
);

/**
 * F-059: attestati di formazione degli addetti (aziendali). La scadenza si inserisce a mano
 * (Q-015): nessuna validità calcolata. Si archiviano, non si cancellano.
 */
export const attestatoFormazione = pgTable(
  'attestato_formazione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    addettoId: uuid('addetto_id').notNull(),
    tipo: text('tipo').notNull(),
    ente: text('ente'),
    rilasciatoIl: date('rilasciato_il', { mode: 'string' }).notNull(),
    scadeIl: date('scade_il', { mode: 'string' }),
    /** Giorni prima della scadenza in cui l'attestato è "in scadenza" (facoltativo). */
    preavvisoGiorni: integer('preavviso_giorni'),
    fileId: uuid('file_id'),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('attestato_formazione_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'attestato_formazione_addetto_fk',
      columns: [t.tenantId, t.addettoId],
      foreignColumns: [addetto.tenantId, addetto.id],
    }),
    index('attestato_formazione_scadenza_idx').on(t.tenantId, t.scadeIl),
    check(
      'attestato_formazione_preavviso',
      sql`${t.preavvisoGiorni} IS NULL OR ${t.preavvisoGiorni} BETWEEN 1 AND 365`,
    ),
    check(
      'attestato_formazione_date',
      sql`${t.scadeIl} IS NULL OR ${t.scadeIl} >= ${t.rilasciatoIl}`,
    ),
  ],
);

/** F-060: piano HACCP aziendale (`sede_id` vuota) o di una sede. */
export const piano = pgTable(
  'piano',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    titolo: text('titolo').notNull(),
    /** Versione in uso (la bozza finché non c'è un'approvata, F-064). */
    versioneCorrenteId: uuid('versione_corrente_id'),
    /**
     * F-228: riesame periodico configurato dall'azienda, nessun default (vuoto ⇒ nulla scade).
     * `{ogni: number, unita: 'giorni' | 'settimane' | 'mesi'}`.
     */
    riesameIntervallo: jsonb('riesame_intervallo'),
    riesameProssimoIl: date('riesame_prossimo_il', { mode: 'string' }),
    riesamePreavvisoGiorni: integer('riesame_preavviso_giorni'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('piano_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'piano_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check(
      'piano_riesame_preavviso',
      sql`${t.riesamePreavvisoGiorni} IS NULL OR ${t.riesamePreavvisoGiorni} BETWEEN 1 AND 365`,
    ),
  ],
);

/** F-060: versioni del piano; il contenuto si modifica solo in `bozza` (workflow con F-064). */
export const pianoVersione = pgTable(
  'piano_versione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    pianoId: uuid('piano_id').notNull(),
    numero: integer('numero').notNull(),
    stato: text('stato').notNull().default('bozza'),
    noteRevisione: text('note_revisione'),
    /** F-064: motivo del rifiuto. */
    notaRifiuto: text('nota_rifiuto'),
    snapshot: jsonb('snapshot'),
    hashSnapshot: text('hash_snapshot'),
    inviataIl: timestamp('inviata_il', { withTimezone: true }),
    approvataIl: timestamp('approvata_il', { withTimezone: true }),
    approvataDa: uuid('approvata_da').references(() => utente.id),
    firmaId: uuid('firma_id'),
    /** F-061: diagramma di flusso caricato (immagine o PDF, tabella `file`). */
    diagrammaFileId: uuid('diagramma_file_id'),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('piano_versione_tenant_id_id_key').on(t.tenantId, t.id),
    unique('piano_versione_numero_key').on(t.pianoId, t.numero),
    foreignKey({
      name: 'piano_versione_piano_fk',
      columns: [t.tenantId, t.pianoId],
      foreignColumns: [piano.tenantId, piano.id],
    }),
    check(
      'piano_versione_stato',
      sql`${t.stato} IN ('bozza', 'in_approvazione', 'approvata', 'superata', 'rifiutata')`,
    ),
  ],
);

/** F-060: sezioni di una versione del piano (titolo, contenuto markdown, ordine). */
export const pianoSezione = pgTable(
  'piano_sezione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    versioneId: uuid('versione_id').notNull(),
    chiave: text('chiave').notNull(),
    titolo: text('titolo').notNull(),
    contenuto: text('contenuto').notNull().default(''),
    ordine: integer('ordine').notNull().default(0),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('piano_sezione_tenant_id_id_key').on(t.tenantId, t.id),
    unique('piano_sezione_chiave_key').on(t.versioneId, t.chiave),
    foreignKey({
      name: 'piano_sezione_versione_fk',
      columns: [t.tenantId, t.versioneId],
      foreignColumns: [pianoVersione.tenantId, pianoVersione.id],
    }),
    index('piano_sezione_ordine_idx').on(t.versioneId, t.ordine),
  ],
);

/** F-065: catalogo dei riferimenti normativi del tenant, vuoto di default (Q-001). */
export const riferimentoNormativo = pgTable(
  'riferimento_normativo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    titolo: text('titolo').notNull(),
    estremi: text('estremi'),
    articolo: text('articolo'),
    url: text('url'),
    note: text('note'),
    /** F-105: data dell'ultima verifica di estremi e indirizzo. */
    verificatoIl: date('verificato_il'),
    /** F-105: voce del catalogo di piattaforma da cui è importato (una sola volta per tenant). */
    codiceCatalogo: text('codice_catalogo'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('riferimento_normativo_tenant_id_id_key').on(t.tenantId, t.id),
    unique('riferimento_normativo_catalogo_key').on(t.tenantId, t.codiceCatalogo),
  ],
);

/** F-065: associazione di un riferimento a sezioni, fasi, CCP/CP o modelli di registro. */
export const riferimentoCollegamento = pgTable(
  'riferimento_collegamento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    riferimentoId: uuid('riferimento_id').notNull(),
    entitaTipo: text('entita_tipo').notNull(),
    entitaId: uuid('entita_id').notNull(),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('riferimento_collegamento_key').on(t.riferimentoId, t.entitaTipo, t.entitaId),
    foreignKey({
      name: 'riferimento_collegamento_riferimento_fk',
      columns: [t.tenantId, t.riferimentoId],
      foreignColumns: [riferimentoNormativo.tenantId, riferimentoNormativo.id],
    }).onDelete('cascade'),
    index('riferimento_collegamento_entita_idx').on(t.tenantId, t.entitaTipo, t.entitaId),
    check(
      'riferimento_collegamento_tipo',
      sql`${t.entitaTipo} IN ('piano_sezione', 'fase_processo', 'punto_critico', 'modello_registro')`,
    ),
  ],
);

/** F-061: fasi di processo di una versione del piano, con i predecessori (diagramma testuale). */
export const faseProcesso = pgTable(
  'fase_processo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    versioneId: uuid('versione_id').notNull(),
    codice: text('codice'),
    nome: text('nome').notNull(),
    descrizione: text('descrizione'),
    ordine: integer('ordine').notNull().default(0),
    fasiPrecedenti: uuid('fasi_precedenti')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** F-096: posizione `{x, y}` nel diagramma (vuota: disposizione automatica). */
    posizione: jsonb('posizione'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('fase_processo_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'fase_processo_versione_fk',
      columns: [t.tenantId, t.versioneId],
      foreignColumns: [pianoVersione.tenantId, pianoVersione.id],
    }),
    index('fase_processo_ordine_idx').on(t.versioneId, t.ordine),
  ],
);

/**
 * F-062: matrice del rischio del tenant (una), definita dal consulente (Q-003): assi con i
 * livelli, operazione e soglie. Nessun valore predefinito.
 */
export const matriceRischio = pgTable(
  'matrice_rischio',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    assi: jsonb('assi').notNull(),
    operazione: text('operazione').notNull(),
    soglie: jsonb('soglie').notNull(),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('matrice_rischio_tenant_key').on(t.tenantId),
    check('matrice_rischio_operazione', sql`${t.operazione} IN ('prodotto', 'somma')`),
  ],
);

/** F-062: pericoli per fase con valutazione sulla matrice; nessuna classificazione CCP automatica. */
export const pericolo = pgTable(
  'pericolo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    versioneId: uuid('versione_id').notNull(),
    faseId: uuid('fase_id').notNull(),
    categoria: text('categoria').notNull(),
    descrizione: text('descrizione').notNull(),
    /** Livello scelto per ogni asse della matrice: `{chiave: valore}`. */
    valutazione: jsonb('valutazione').notNull().default({}),
    significativo: boolean('significativo').notNull().default(false),
    misureControllo: text('misure_controllo'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('pericolo_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'pericolo_versione_fk',
      columns: [t.tenantId, t.versioneId],
      foreignColumns: [pianoVersione.tenantId, pianoVersione.id],
    }),
    foreignKey({
      name: 'pericolo_fase_fk',
      columns: [t.tenantId, t.faseId],
      foreignColumns: [faseProcesso.tenantId, faseProcesso.id],
    }).onDelete('cascade'),
    check(
      'pericolo_categoria',
      sql`${t.categoria} IN ('biologico', 'chimico', 'fisico', 'allergene', 'altro')`,
    ),
    index('pericolo_fase_idx').on(t.versioneId, t.faseId),
  ],
);

/**
 * F-063: punti critici (CCP/CP/altro, scelti dal consulente) di una versione del piano. Il
 * `codice` è stabile tra le versioni e collega i punti di controllo operativi
 * (`punto_controllo.punto_critico_codice`).
 */
export const puntoCritico = pgTable(
  'punto_critico',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    versioneId: uuid('versione_id').notNull(),
    faseId: uuid('fase_id').notNull(),
    pericoloId: uuid('pericolo_id'),
    tipo: text('tipo').notNull(),
    codice: text('codice').notNull(),
    limitiCritici: text('limiti_critici'),
    monitoraggio: text('monitoraggio'),
    azioniCorrettive: text('azioni_correttive'),
    verifiche: text('verifiche'),
    responsabile: text('responsabile'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('punto_critico_tenant_id_id_key').on(t.tenantId, t.id),
    unique('punto_critico_codice_key').on(t.versioneId, t.codice),
    foreignKey({
      name: 'punto_critico_versione_fk',
      columns: [t.tenantId, t.versioneId],
      foreignColumns: [pianoVersione.tenantId, pianoVersione.id],
    }),
    foreignKey({
      name: 'punto_critico_fase_fk',
      columns: [t.tenantId, t.faseId],
      foreignColumns: [faseProcesso.tenantId, faseProcesso.id],
    }).onDelete('cascade'),
    // In migrazione: ON DELETE SET NULL ("pericolo_id"), così il tenant resta valorizzato.
    foreignKey({
      name: 'punto_critico_pericolo_fk',
      columns: [t.tenantId, t.pericoloId],
      foreignColumns: [pericolo.tenantId, pericolo.id],
    }),
    check('punto_critico_tipo', sql`${t.tipo} IN ('CCP', 'CP', 'altro')`),
  ],
);

/**
 * F-152: proposta di aggiornamento di un piano nata da una modifica della configurazione
 * (nuovo punto di controllo, attrezzatura, modello di registro, fornitore). Non tocca il piano:
 * si accoglie preparando una revisione (approvata poi con F-064) o si ignora.
 */
export const propostaPiano = pgTable(
  'proposta_piano',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    pianoId: uuid('piano_id').notNull(),
    evento: text('evento').notNull(),
    entitaTipo: text('entita_tipo').notNull(),
    entitaId: uuid('entita_id').notNull(),
    descrizione: text('descrizione').notNull(),
    /** Chiavi delle sezioni suggerite da rivedere. */
    sezioni: text('sezioni')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    stato: text('stato').notNull().default('aperta'),
    versioneId: uuid('versione_id'),
    gestitaIl: timestamp('gestita_il', { withTimezone: true }),
    gestitaDa: uuid('gestita_da').references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('proposta_piano_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'proposta_piano_piano_fk',
      columns: [t.tenantId, t.pianoId],
      foreignColumns: [piano.tenantId, piano.id],
    }),
    check('proposta_piano_stato', sql`${t.stato} IN ('aperta', 'accolta', 'ignorata')`),
    index('proposta_piano_aperte_idx').on(t.tenantId, t.pianoId, t.stato),
  ],
);

/**
 * F-067: regola di notifica per evento, aziendale (`sede_id` vuota) o di sede (prevale):
 * destinatari, canali, anticipo e attivazione. Senza regola valgono i destinatari predefiniti
 * dell'evento (esempio da adattare).
 */
export const regolaNotifica = pgTable(
  'regola_notifica',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    evento: text('evento').notNull(),
    ruoli: text('ruoli')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    utenti: uuid('utenti')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    canali: text('canali')
      .array()
      .notNull()
      .default(sql`'{in_app}'::text[]`),
    anticipoMinuti: integer('anticipo_minuti'),
    attiva: boolean('attiva').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('regola_notifica_tenant_id_id_key').on(t.tenantId, t.id),
    unique('regola_notifica_evento_key').on(t.tenantId, t.sedeId, t.evento).nullsNotDistinct(),
    foreignKey({
      name: 'regola_notifica_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check(
      'regola_notifica_anticipo',
      sql`${t.anticipoMinuti} IS NULL OR ${t.anticipoMinuti} BETWEEN 0 AND 525600`,
    ),
  ],
);

/**
 * F-070: soglie di scadenza già avvisate (una notifica per soglia, non una al giorno). Una
 * nuova data di scadenza riapre gli avvisi.
 */
export const scadenzaAvvisata = pgTable(
  'scadenza_avvisata',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    entitaTipo: text('entita_tipo').notNull(),
    entitaId: uuid('entita_id').notNull(),
    scadenza: date('scadenza', { mode: 'string' }).notNull(),
    soglia: text('soglia').notNull(),
    creataIl: timestamp('creata_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('scadenza_avvisata_key').on(t.tenantId, t.entitaTipo, t.entitaId, t.scadenza, t.soglia),
    check('scadenza_avvisata_soglia', sql`${t.soglia} IN ('in_scadenza', 'scaduto')`),
    check(
      'scadenza_avvisata_tipo',
      // F-221: anche la prossima verifica degli strumenti di misura; F-228: il riesame del piano;
      // F-222: il prossimo campionamento del piano delle analisi.
      // F-232: la prossima rivalutazione di un fornitore.
      sql`${t.entitaTipo} IN ('documento', 'attestato_formazione', 'manutenzione_piano', 'strumento_misura', 'riesame_piano', 'voce_campionamento', 'fornitore_rivalutazione')`,
    ),
  ],
);

/**
 * F-071: invii email immediati di una notifica (canale `email` della regola). Il job
 * `notifiche-email` li spedisce con ripetizioni a backoff (massimo 5 tentativi).
 */
export const notificaInvio = pgTable(
  'notifica_invio',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    notificaId: uuid('notifica_id').notNull(),
    canale: text('canale').notNull().default('email'),
    stato: text('stato').notNull().default('in_coda'),
    tentativi: integer('tentativi').notNull().default(0),
    prossimoTentativo: timestamp('prossimo_tentativo', { withTimezone: true })
      .notNull()
      .defaultNow(),
    errore: text('errore'),
    inviataIl: timestamp('inviata_il', { withTimezone: true }),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('notifica_invio_tenant_id_id_key').on(t.tenantId, t.id),
    unique('notifica_invio_notifica_canale_key').on(t.notificaId, t.canale),
    foreignKey({
      name: 'notifica_invio_notifica_fk',
      columns: [t.tenantId, t.notificaId],
      foreignColumns: [notifica.tenantId, notifica.id],
    }),
    index('notifica_invio_da_inviare_idx')
      .on(t.tenantId, t.prossimoTentativo)
      .where(sql`stato = 'in_coda'`),
    // F-094: canale `push` (Web Push) oltre all'email.
    check('notifica_invio_canale', sql`${t.canale} IN ('email', 'push')`),
    check(
      'notifica_invio_stato',
      sql`${t.stato} IN ('in_coda', 'inviata', 'fallita', 'annullata')`,
    ),
  ],
);

/**
 * F-071: preferenze dell'utente per evento e canale (`email` immediata, `digest`). Globale (vale
 * per tutte le aziende); una riga solo quando l'utente cambia il comportamento predefinito.
 */
export const preferenzaNotifica = pgTable(
  'preferenza_notifica',
  {
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    evento: text('evento').notNull(),
    canale: text('canale').notNull(),
    attiva: boolean('attiva').notNull(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    primaryKey({ name: 'preferenza_notifica_pkey', columns: [t.utenteId, t.evento, t.canale] }),
    // F-094: `push` spegne le notifiche push di un evento.
    check('preferenza_notifica_canale', sql`${t.canale} IN ('email', 'digest', 'push')`),
  ],
);

/**
 * F-071: digest email giornaliero dell'utente (uno solo per tutte le aziende). Il token di
 * disiscrizione serve solo a spegnere il digest dal link nell'email.
 */
export const impostazioneDigest = pgTable(
  'impostazione_digest',
  {
    utenteId: uuid('utente_id')
      .primaryKey()
      .references(() => utente.id),
    attivo: boolean('attivo').notNull().default(true),
    /** Ora locale (Europe/Rome) di invio. */
    ora: integer('ora').notNull(),
    tokenDisiscrizione: text('token_disiscrizione')
      .notNull()
      .unique('impostazione_digest_token_key')
      .default(
        sql`replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')`,
      ),
    ultimoInvio: date('ultimo_invio', { mode: 'string' }),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [check('impostazione_digest_ora', sql`${t.ora} BETWEEN 0 AND 23`)],
);

/**
 * F-076: esportazioni in PDF richieste da un utente. Il worker genera il file (Chromium), lo
 * salva come `file` (funzionalità `export`) e lo rende scaricabile fino a `scade_il`.
 */
export const exportJob = pgTable(
  'export_job',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    richiestoDa: uuid('richiesto_da')
      .notNull()
      .references(() => utente.id),
    tipo: text('tipo').notNull(),
    parametri: jsonb('parametri').notNull().default({}),
    stato: text('stato').notNull().default('in_coda'),
    fileId: uuid('file_id'),
    /** Impronta SHA-256 dei dati stampata nel piè di pagina. */
    impronta: text('impronta'),
    errore: text('errore'),
    creatoIl: creatoIl(),
    completatoIl: timestamp('completato_il', { withTimezone: true }),
    scadeIl: timestamp('scade_il', { withTimezone: true }),
  },
  (t) => [
    unique('export_job_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'export_job_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'export_job_file_fk',
      columns: [t.tenantId, t.fileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    index('export_job_richiesto_idx').on(t.tenantId, t.richiestoDa, t.creatoIl),
    check('export_job_stato', sql`${t.stato} IN ('in_coda', 'in_corso', 'completato', 'errore')`),
  ],
);

/** F-139: anagrafica delle materie prime dell'azienda (nessun elenco precaricato). */
export const materiaPrima = pgTable(
  'materia_prima',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    categoria: text('categoria'),
    /** Unità di misura abituale (es. kg, pz, l). */
    unita: text('unita'),
    /** Fornitori abituali (per proporli al ricevimento). */
    fornitori: uuid('fornitori')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    attiva: boolean('attiva').notNull().default(true),
    /**
     * F-241 (corsia A): durata in giorni decisa dall'azienda, per proporre la scadenza al
     * ricevimento (data + durata). Nessun default: vuota = nessuna proposta.
     */
    durataGiorni: integer('durata_giorni'),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('materia_prima_tenant_id_id_key').on(t.tenantId, t.id),
    unique('materia_prima_nome_key').on(t.tenantId, t.nome),
    // F-241 (corsia A)
    check('materia_prima_durata', sql`${t.durataGiorni} IS NULL OR ${t.durataGiorni} > 0`),
  ],
);

/**
 * F-139: lotti ricevuti in una sede (righe del ricevimento merci): materia prima, codice del
 * lotto, scadenza o TMC, quantità, fornitore e registrazione del ricevimento. In giacenza finché
 * non è segnato esaurito.
 */
export const lotto = pgTable(
  'lotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    materiaPrimaId: uuid('materia_prima_id').notNull(),
    codice: text('codice').notNull(),
    scadenza: date('scadenza', { mode: 'string' }),
    /** `scadenza` (data di scadenza) o `tmc` (termine minimo di conservazione). */
    tipoScadenza: text('tipo_scadenza'),
    quantita: numeric('quantita', { precision: 12, scale: 3, mode: 'number' }),
    unita: text('unita'),
    fornitoreId: uuid('fornitore_id'),
    registrazioneId: uuid('registrazione_id'),
    ricevutoIl: timestamp('ricevuto_il', { withTimezone: true }).notNull(),
    esauritoIl: timestamp('esaurito_il', { withTimezone: true }),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('lotto_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'lotto_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'lotto_materia_prima_fk',
      columns: [t.tenantId, t.materiaPrimaId],
      foreignColumns: [materiaPrima.tenantId, materiaPrima.id],
    }),
    foreignKey({
      name: 'lotto_fornitore_fk',
      columns: [t.tenantId, t.fornitoreId],
      foreignColumns: [fornitore.tenantId, fornitore.id],
    }),
    foreignKey({
      name: 'lotto_registrazione_fk',
      columns: [t.tenantId, t.registrazioneId],
      foreignColumns: [registrazione.tenantId, registrazione.id],
    }),
    index('lotto_sede_idx').on(t.tenantId, t.sedeId, t.materiaPrimaId, t.scadenza),
    index('lotto_registrazione_idx').on(t.registrazioneId),
    check(
      'lotto_tipo_scadenza',
      sql`${t.tipoScadenza} IS NULL OR ${t.tipoScadenza} IN ('scadenza', 'tmc')`,
    ),
    check('lotto_quantita', sql`${t.quantita} IS NULL OR ${t.quantita} > 0`),
  ],
);

/**
 * F-140: documenti di trasporto (DDT) fotografati al ricevimento: pagine come file della sede
 * (funzionalità `registri`), collegati alla registrazione del ricevimento (e quindi ai lotti).
 */
export const ddt = pgTable(
  'ddt',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    fornitoreId: uuid('fornitore_id'),
    numero: text('numero').notNull(),
    data: date('data', { mode: 'string' }).notNull(),
    registrazioneId: uuid('registrazione_id'),
    /** Pagine in ordine (file caricati della sede). */
    pagine: uuid('pagine').array().notNull(),
    note: text('note'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('ddt_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'ddt_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'ddt_fornitore_fk',
      columns: [t.tenantId, t.fornitoreId],
      foreignColumns: [fornitore.tenantId, fornitore.id],
    }),
    foreignKey({
      name: 'ddt_registrazione_fk',
      columns: [t.tenantId, t.registrazioneId],
      foreignColumns: [registrazione.tenantId, registrazione.id],
    }),
    index('ddt_sede_data_idx').on(t.tenantId, t.sedeId, t.data),
    check('ddt_pagine', sql`cardinality(${t.pagine}) BETWEEN 1 AND 20`),
  ],
);

/** F-142: ricette dell'azienda; gli ingredienti sono la composizione (F-300, F-315). */
export const ricetta = pgTable(
  'ricetta',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    note: text('note'),
    attiva: boolean('attiva').notNull().default(true),
    /** F-300: `prodotto` (vendibile) o `semilavorato` (usabile in altre ricette). */
    tipo: text('tipo').notNull().default('prodotto'),
    /** F-300: peso finale / peso degli ingredienti × 100, inserita dall'utente (nessun default). */
    resaPercentuale: numeric('resa_percentuale', { precision: 6, scale: 2, mode: 'number' }),
    /** F-300: peso di una porzione in grammi. */
    pesoPorzioneG: numeric('peso_porzione_g', { precision: 10, scale: 3, mode: 'number' }),
    /** F-300: porzioni che si ottengono da una ricetta. */
    porzioniPerRicetta: integer('porzioni_per_ricetta'),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('ricetta_tenant_id_id_key').on(t.tenantId, t.id),
    unique('ricetta_nome_key').on(t.tenantId, t.nome),
    check('ricetta_tipo', sql`${t.tipo} IN ('prodotto', 'semilavorato')`),
    check(
      'ricetta_resa',
      sql`${t.resaPercentuale} IS NULL OR (${t.resaPercentuale} > 0 AND ${t.resaPercentuale} <= 1000)`,
    ),
    check('ricetta_porzione', sql`${t.pesoPorzioneG} IS NULL OR ${t.pesoPorzioneG} > 0`),
    check('ricetta_porzioni', sql`${t.porzioniPerRicetta} IS NULL OR ${t.porzioniPerRicetta} > 0`),
  ],
);

/** F-142: preparazione della sede con il proprio lotto interno. */
export const preparazione = pgTable(
  'preparazione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    ricettaId: uuid('ricetta_id'),
    nome: text('nome').notNull(),
    /** Lotto interno, unico nella sede (es. 20261002-1). */
    lottoInterno: text('lotto_interno').notNull(),
    preparataIl: timestamp('preparata_il', { withTimezone: true }).notNull(),
    quantita: numeric('quantita', { precision: 12, scale: 3, mode: 'number' }),
    unita: text('unita'),
    note: text('note'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('preparazione_tenant_id_id_key').on(t.tenantId, t.id),
    unique('preparazione_lotto_key').on(t.tenantId, t.sedeId, t.lottoInterno),
    foreignKey({
      name: 'preparazione_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'preparazione_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    index('preparazione_sede_idx').on(t.tenantId, t.sedeId, t.preparataIl),
    check('preparazione_quantita', sql`${t.quantita} IS NULL OR ${t.quantita} > 0`),
  ],
);

/**
 * F-142: ingredienti di una preparazione: un lotto ricevuto o un'altra preparazione (più livelli
 * di tracciabilità, F-143).
 */
export const preparazioneIngrediente = pgTable(
  'preparazione_ingrediente',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    preparazioneId: uuid('preparazione_id').notNull(),
    lottoId: uuid('lotto_id'),
    daPreparazioneId: uuid('da_preparazione_id'),
  },
  (t) => [
    foreignKey({
      name: 'preparazione_ingrediente_preparazione_fk',
      columns: [t.tenantId, t.preparazioneId],
      foreignColumns: [preparazione.tenantId, preparazione.id],
    }),
    foreignKey({
      name: 'preparazione_ingrediente_lotto_fk',
      columns: [t.tenantId, t.lottoId],
      foreignColumns: [lotto.tenantId, lotto.id],
    }),
    foreignKey({
      name: 'preparazione_ingrediente_da_preparazione_fk',
      columns: [t.tenantId, t.daPreparazioneId],
      foreignColumns: [preparazione.tenantId, preparazione.id],
    }),
    index('preparazione_ingrediente_preparazione_idx').on(t.preparazioneId),
    index('preparazione_ingrediente_lotto_idx').on(t.lottoId),
    index('preparazione_ingrediente_da_idx').on(t.daPreparazioneId),
    check(
      'preparazione_ingrediente_uno',
      sql`(${t.lottoId} IS NULL) <> (${t.daPreparazioneId} IS NULL)`,
    ),
    check(
      'preparazione_ingrediente_non_se_stessa',
      sql`${t.daPreparazioneId} IS NULL OR ${t.daPreparazioneId} <> ${t.preparazioneId}`,
    ),
  ],
);

/**
 * F-098: checklist per gli audit interni (verifiche), configurate dal consulente: voci
 * `[{id, testo, sezione?}]`. Nessuna checklist precaricata.
 */
export const checklistVerifica = pgTable(
  'checklist_verifica',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    descrizione: text('descrizione'),
    voci: jsonb('voci').notNull().default([]),
    attiva: boolean('attiva').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('checklist_verifica_tenant_id_id_key').on(t.tenantId, t.id),
    unique('checklist_verifica_nome_key').on(t.tenantId, t.nome),
  ],
);

/**
 * F-098: audit interno di una sede: pianificato con una checklist (copiata al momento della
 * pianificazione), compilato con l'esito di ogni voce `{[voceId]: {esito, note, ncId}}` e
 * completato; da completato non si modifica più.
 */
export const verificaInterna = pgTable(
  'verifica_interna',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    checklistId: uuid('checklist_id').notNull(),
    titolo: text('titolo').notNull(),
    voci: jsonb('voci').notNull(),
    pianificataIl: date('pianificata_il').notNull(),
    stato: text('stato').notNull().default('pianificata'),
    auditore: text('auditore'),
    esiti: jsonb('esiti').notNull().default({}),
    note: text('note'),
    eseguitaIl: timestamp('eseguita_il', { withTimezone: true }),
    completataDa: uuid('completata_da').references(() => utente.id),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('verifica_interna_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'verifica_interna_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'verifica_interna_checklist_fk',
      columns: [t.tenantId, t.checklistId],
      foreignColumns: [checklistVerifica.tenantId, checklistVerifica.id],
    }),
    index('verifica_interna_sede_idx').on(t.tenantId, t.sedeId, t.pianificataIl),
    check('verifica_interna_stato', sql`${t.stato} IN ('pianificata', 'completata', 'annullata')`),
  ],
);

/**
 * F-164: modelli di documento dell'azienda (copiati da quelli della piattaforma o nuovi): testo
 * a sezioni e campi da compilare `[{titolo, testo, campi[]}]`, categoria proposta dell'archivio.
 */
export const modelloDocumento = pgTable(
  'modello_documento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    titolo: text('titolo').notNull(),
    descrizione: text('descrizione'),
    categoriaId: uuid('categoria_id'),
    sezioni: jsonb('sezioni').notNull(),
    /** Codice del modello della piattaforma da cui è stato copiato. */
    daModello: text('da_modello'),
    attivo: boolean('attivo').notNull().default(true),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('modello_documento_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'modello_documento_categoria_fk',
      columns: [t.tenantId, t.categoriaId],
      foreignColumns: [categoriaDocumento.tenantId, categoriaDocumento.id],
    }),
  ],
);

/**
 * F-166: modello di documento compilato (copia delle sezioni al momento della compilazione e
 * valori per id del campo); il PDF si genera con l'esportazione `documento_compilato`.
 */
export const compilazioneDocumento = pgTable(
  'compilazione_documento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    /** Uuid del modello dell'azienda o codice del modello della piattaforma. */
    modelloId: text('modello_id').notNull(),
    titolo: text('titolo').notNull(),
    sezioni: jsonb('sezioni').notNull(),
    valori: jsonb('valori').notNull(),
    compilatoDa: uuid('compilato_da')
      .notNull()
      .references(() => utente.id),
    compilatoIl: timestamp('compilato_il', { withTimezone: true }).notNull().defaultNow(),
    exportId: uuid('export_id'),
    /** F-167: salvataggio del PDF nell'archivio documenti (nuovo documento o nuova versione). */
    archivia: boolean('archivia').notNull().default(false),
    categoriaId: uuid('categoria_id'),
    documentoId: uuid('documento_id'),
  },
  (t) => [
    unique('compilazione_documento_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'compilazione_documento_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    index('compilazione_documento_modello_idx').on(t.tenantId, t.modelloId, t.compilatoIl),
    index('compilazione_documento_documento_idx').on(t.tenantId, t.documentoId),
  ],
);

// ── corsia A ──

/**
 * F-174: manuale HACCP della sede. Collega la sede al documento dell'archivio che fa da manuale
 * (versioni, approvazione con firma e storico restano quelli del documento, F-056/F-058): uno
 * solo per sede.
 */
export const manualeHaccp = pgTable(
  'manuale_haccp',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    documentoId: uuid('documento_id').notNull(),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('manuale_haccp_tenant_id_id_key').on(t.tenantId, t.id),
    unique('manuale_haccp_sede_key').on(t.tenantId, t.sedeId),
    foreignKey({
      name: 'manuale_haccp_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'manuale_haccp_documento_fk',
      columns: [t.tenantId, t.documentoId],
      foreignColumns: [documento.tenantId, documento.id],
    }),
  ],
);

/**
 * F-171: dati legali dell'azienda (una riga per azienda): titolare o legale rappresentante
 * (dati personali: export e cancellazione come da docs/10), sede legale, REA, Camera di
 * commercio, PEC e visura camerale nell'archivio documenti. Tutti facoltativi. Si aggiorna,
 * mai cancellata da app_user: la cancellazione dei dati del titolare svuota i campi.
 */
export const datiLegaliAzienda = pgTable(
  'dati_legali_azienda',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    titolareNome: text('titolare_nome'),
    titolareCognome: text('titolare_cognome'),
    titolareCodiceFiscale: text('titolare_codice_fiscale'),
    /** Testo libero: "Titolare", "Legale rappresentante"… */
    titolareQualifica: text('titolare_qualifica'),
    titolareTelefono: text('titolare_telefono'),
    titolareEmail: text('titolare_email'),
    sedeLegaleIndirizzo: text('sede_legale_indirizzo'),
    sedeLegaleComune: text('sede_legale_comune'),
    sedeLegaleProvincia: text('sede_legale_provincia'),
    sedeLegaleCap: text('sede_legale_cap'),
    numeroRea: text('numero_rea'),
    cameraCommercio: text('camera_commercio'),
    pec: text('pec'),
    /** Visura camerale: documento dell'archivio (aziendale) e data del documento. */
    visuraDocumentoId: uuid('visura_documento_id'),
    visuraData: date('visura_data'),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('dati_legali_azienda_tenant_id_id_key').on(t.tenantId, t.id),
    unique('dati_legali_azienda_tenant_key').on(t.tenantId),
    foreignKey({
      name: 'dati_legali_azienda_visura_fk',
      columns: [t.tenantId, t.visuraDocumentoId],
      foreignColumns: [documento.tenantId, documento.id],
    }),
  ],
);

/**
 * F-171: SCIA / notifica sanitaria della sede (una riga per sede) ed eventuale riconoscimento;
 * la ricevuta è un documento dell'archivio della sede con la data del documento. Tutti
 * facoltativi; si aggiorna, mai cancellata da app_user.
 */
export const sciaSede = pgTable(
  'scia_sede',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    /** Numero o protocollo della SCIA/notifica, come riportato sulla ricevuta. */
    numeroProtocollo: text('numero_protocollo'),
    dataPresentazione: date('data_presentazione'),
    /** Comune o SUAP a cui è stata presentata. */
    comuneSuap: text('comune_suap'),
    attivitaDichiarate: text('attivita_dichiarate'),
    riconoscimentoNumero: text('riconoscimento_numero'),
    riconoscimentoData: date('riconoscimento_data'),
    ricevutaDocumentoId: uuid('ricevuta_documento_id'),
    ricevutaData: date('ricevuta_data'),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('scia_sede_tenant_id_id_key').on(t.tenantId, t.id),
    unique('scia_sede_sede_key').on(t.tenantId, t.sedeId),
    foreignKey({
      name: 'scia_sede_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'scia_sede_ricevuta_fk',
      columns: [t.tenantId, t.ricevutaDocumentoId],
      foreignColumns: [documento.tenantId, documento.id],
    }),
  ],
);

/**
 * F-172: link in sola lettura per l'organo di controllo (QR). Nel DB solo l'hash SHA-256 del
 * token; sezioni incluse scelte dall'azienda, periodo dei registri fisso, scadenza scelta alla
 * generazione, revoca. Al più un link non revocato per sede (indice unico parziale nella
 * migrazione custom 0117). Il pacchetto PDF, se incluso, è una richiesta di export generata con
 * il link. Si revoca, mai cancellato.
 */
export const accessoIspettore = pgTable(
  'accesso_ispettore',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    sezioni: text('sezioni').array().notNull(),
    dal: date('dal').notNull(),
    al: date('al').notNull(),
    exportId: uuid('export_id'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    scadeIl: timestamp('scade_il', { withTimezone: true }).notNull(),
    revocatoIl: timestamp('revocato_il', { withTimezone: true }),
    revocatoDa: uuid('revocato_da').references(() => utente.id),
  },
  (t) => [
    unique('accesso_ispettore_tenant_id_id_key').on(t.tenantId, t.id),
    unique('accesso_ispettore_token_hash_key').on(t.tokenHash),
    check('accesso_ispettore_periodo', sql`${t.dal} <= ${t.al}`),
    foreignKey({
      name: 'accesso_ispettore_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'accesso_ispettore_export_fk',
      columns: [t.tenantId, t.exportId],
      foreignColumns: [exportJob.tenantId, exportJob.id],
    }),
  ],
);

/**
 * F-221: strumento di misura della sede (termometro, sonda, bilancia…), collegabile a
 * un'attrezzatura. Tolleranza, intervallo tra le verifiche e preavviso li configura l'azienda
 * (nessun default). `ultima_verifica_il`/`ultimo_esito` riassumono l'ultima verifica registrata.
 * Si disattiva, non si cancella.
 */
export const strumentoMisura = pgTable(
  'strumento_misura',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    attrezzaturaId: uuid('attrezzatura_id'),
    nome: text('nome').notNull(),
    tipo: text('tipo').notNull(),
    codice: text('codice'),
    marcaModello: text('marca_modello'),
    unitaMisura: text('unita_misura'),
    tolleranza: numeric('tolleranza', { precision: 14, scale: 6, mode: 'number' }),
    /** `{ogni: number, unita: 'giorni' | 'settimane' | 'mesi'}` */
    intervallo: jsonb('intervallo'),
    prossimaVerificaIl: date('prossima_verifica_il', { mode: 'string' }),
    preavvisoGiorni: integer('preavviso_giorni'),
    ultimaVerificaIl: date('ultima_verifica_il', { mode: 'string' }),
    ultimoEsito: text('ultimo_esito'),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('strumento_misura_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'strumento_misura_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'strumento_misura_attrezzatura_fk',
      columns: [t.tenantId, t.attrezzaturaId],
      foreignColumns: [attrezzatura.tenantId, attrezzatura.id],
    }),
    check(
      'strumento_misura_tipo',
      sql`${t.tipo} IN ('termometro', 'sonda', 'registratore', 'bilancia', 'altro')`,
    ),
    check('strumento_misura_tolleranza', sql`${t.tolleranza} IS NULL OR ${t.tolleranza} >= 0`),
    check(
      'strumento_misura_preavviso',
      sql`${t.preavvisoGiorni} IS NULL OR ${t.preavvisoGiorni} BETWEEN 1 AND 365`,
    ),
    check(
      'strumento_misura_esito',
      sql`${t.ultimoEsito} IS NULL OR ${t.ultimoEsito} IN ('entro_tolleranza', 'fuori_tolleranza')`,
    ),
    index('strumento_misura_sede_idx').on(t.tenantId, t.sedeId),
    index('strumento_misura_prossima_idx').on(t.tenantId, t.prossimaVerificaIl),
  ],
);

/**
 * F-221: taratura o verifica di uno strumento (immutabile: solo INSERT/SELECT per app_user).
 * Tolleranza fotografata al momento della verifica; certificati = file (funzionalità
 * manutenzioni) della stessa sede; NC facoltativa se fuori tolleranza.
 */
export const verificaStrumento = pgTable(
  'verifica_strumento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    strumentoId: uuid('strumento_id').notNull(),
    tipo: text('tipo').notNull(),
    eseguitaIl: date('eseguita_il', { mode: 'string' }).notNull(),
    eseguitaDaTesto: text('eseguita_da_testo').notNull(),
    valoreRiferimento: numeric('valore_riferimento', { precision: 14, scale: 6, mode: 'number' }),
    valoreLetto: numeric('valore_letto', { precision: 14, scale: 6, mode: 'number' }),
    scostamento: numeric('scostamento', { precision: 14, scale: 6, mode: 'number' }),
    tolleranza: numeric('tolleranza', { precision: 14, scale: 6, mode: 'number' }),
    esito: text('esito').notNull(),
    note: text('note'),
    certificati: uuid('certificati')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    ncId: uuid('nc_id'),
    registratoDa: uuid('registrato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('verifica_strumento_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'verifica_strumento_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'verifica_strumento_strumento_fk',
      columns: [t.tenantId, t.strumentoId],
      foreignColumns: [strumentoMisura.tenantId, strumentoMisura.id],
    }),
    foreignKey({
      name: 'verifica_strumento_nc_fk',
      columns: [t.tenantId, t.ncId],
      foreignColumns: [nonConformita.tenantId, nonConformita.id],
    }),
    check('verifica_strumento_tipo', sql`${t.tipo} IN ('taratura', 'verifica')`),
    check('verifica_strumento_esito', sql`${t.esito} IN ('entro_tolleranza', 'fuori_tolleranza')`),
    check(
      'verifica_strumento_valori',
      sql`(${t.valoreRiferimento} IS NULL) = (${t.valoreLetto} IS NULL)`,
    ),
    index('verifica_strumento_strumento_idx').on(t.strumentoId, t.eseguitaIl),
  ],
);

/**
 * F-228: riesame periodico documentato del piano (e del manuale della sede). In `bozza` si
 * modifica; con la firma (F-058) diventa `firmato` e non cambia più. Collega la versione del
 * piano e/o del manuale riesaminate, le proposte di aggiornamento (F-152) valutate e, con esito
 * "modifiche necessarie", la proposta creata. Nessun `sede_id`: è quella del piano (come
 * `proposta_piano`), verificata dall'api. Mai cancellato da app_user.
 */
export const riesamePiano = pgTable(
  'riesame_piano',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    pianoId: uuid('piano_id').notNull(),
    stato: text('stato').notNull().default('bozza'),
    eseguitoIl: date('eseguito_il', { mode: 'string' }).notNull(),
    esito: text('esito').notNull(),
    /** Chi ha partecipato al riesame (testo libero: persone, consulente). */
    eseguitoDaTesto: text('eseguito_da_testo').notNull(),
    modifiche: text('modifiche'),
    note: text('note'),
    pianoVersioneId: uuid('piano_versione_id'),
    manualeVersioneId: uuid('manuale_versione_id'),
    /** Proposte di aggiornamento (F-152) valutate nel riesame. */
    proposte: uuid('proposte')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** Proposta creata alla firma quando l'esito è "modifiche necessarie". */
    propostaId: uuid('proposta_id'),
    /** Verbale o altri file (funzionalità piano). */
    allegati: uuid('allegati')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    registratoDa: uuid('registrato_da')
      .notNull()
      .references(() => utente.id),
    firmaId: uuid('firma_id'),
    firmatoIl: timestamp('firmato_il', { withTimezone: true }),
    firmatoDa: uuid('firmato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('riesame_piano_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'riesame_piano_piano_fk',
      columns: [t.tenantId, t.pianoId],
      foreignColumns: [piano.tenantId, piano.id],
    }),
    foreignKey({
      name: 'riesame_piano_versione_fk',
      columns: [t.tenantId, t.pianoVersioneId],
      foreignColumns: [pianoVersione.tenantId, pianoVersione.id],
    }),
    foreignKey({
      name: 'riesame_piano_manuale_fk',
      columns: [t.tenantId, t.manualeVersioneId],
      foreignColumns: [documentoVersione.tenantId, documentoVersione.id],
    }),
    foreignKey({
      name: 'riesame_piano_proposta_fk',
      columns: [t.tenantId, t.propostaId],
      foreignColumns: [propostaPiano.tenantId, propostaPiano.id],
    }),
    foreignKey({
      name: 'riesame_piano_firma_fk',
      columns: [t.tenantId, t.firmaId],
      foreignColumns: [firma.tenantId, firma.id],
    }),
    check('riesame_piano_stato', sql`${t.stato} IN ('bozza', 'firmato')`),
    check('riesame_piano_esito', sql`${t.esito} IN ('nessuna_modifica', 'modifiche_necessarie')`),
    check(
      'riesame_piano_firmato',
      sql`${t.stato} = 'bozza' OR (${t.firmaId} IS NOT NULL AND ${t.firmatoIl} IS NOT NULL)`,
    ),
    index('riesame_piano_piano_idx').on(t.tenantId, t.pianoId, t.eseguitoIl),
  ],
);

/**
 * F-231: procedura operativa dell'azienda, adottata da un modello del catalogo (§22 delle Linee
 * guida, `packages/shared/src/procedure.ts`) o scritta da zero. È il testo di lavoro: in `bozza`
 * si modifica; l'approvazione con firma (F-058) ne fa una `procedura_versione` e lo stato passa ad
 * `approvata` (una modifica successiva la riporta in bozza, la versione in vigore resta). Sede
 * nulla = procedura aziendale. Collegamenti a sezioni del piano (chiavi), modelli di registro e
 * punti di controllo verificati dall'api. Mai cancellata da app_user: si archivia.
 */
export const procedura = pgTable(
  'procedura',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    /** Modello del catalogo adottato e versione del catalogo in quel momento. */
    modelloCodice: text('modello_codice'),
    modelloVersione: text('modello_versione'),
    titolo: text('titolo').notNull(),
    /** Etichette di tipologia di attività (filtro, non normativa). */
    tipologie: text('tipologie')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** `{scopo, campo_applicazione, …}`: testo delle sezioni (schemaSezioniProcedura). */
    sezioni: jsonb('sezioni').notNull(),
    sezioniPiano: text('sezioni_piano')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    modelliRegistro: uuid('modelli_registro')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    puntiControllo: uuid('punti_controllo')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    stato: text('stato').notNull().default('bozza'),
    archiviata: boolean('archiviata').notNull().default(false),
    creataDa: uuid('creata_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('procedura_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'procedura_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check('procedura_stato', sql`${t.stato} IN ('bozza', 'approvata')`),
    index('procedura_tenant_sede_idx').on(t.tenantId, t.sedeId),
  ],
);

/**
 * F-231: versioni approvate (con firma) di una procedura, in sola aggiunta. La più recente è
 * quella in vigore. `contenuto` è il testo firmato (titolo, tipologie, sezioni, collegamenti);
 * `sede_id` è copiato dalla procedura per la `sede_scope`.
 */
export const proceduraVersione = pgTable(
  'procedura_versione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    proceduraId: uuid('procedura_id').notNull(),
    sedeId: uuid('sede_id'),
    numero: integer('numero').notNull(),
    contenuto: jsonb('contenuto').notNull(),
    firmaId: uuid('firma_id').notNull(),
    approvataDa: uuid('approvata_da')
      .notNull()
      .references(() => utente.id),
    approvataIl: timestamp('approvata_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('procedura_versione_tenant_id_id_key').on(t.tenantId, t.id),
    unique('procedura_versione_numero_key').on(t.proceduraId, t.numero),
    foreignKey({
      name: 'procedura_versione_procedura_fk',
      columns: [t.tenantId, t.proceduraId],
      foreignColumns: [procedura.tenantId, procedura.id],
    }),
    foreignKey({
      name: 'procedura_versione_firma_fk',
      columns: [t.tenantId, t.firmaId],
      foreignColumns: [firma.tenantId, firma.id],
    }),
    check('procedura_versione_numero_positivo', sql`${t.numero} > 0`),
  ],
);

/**
 * F-222: voce del piano di campionamento della sede (analisi microbiologiche e di laboratorio):
 * matrice (alimento, superficie/tampone, acqua, ambiente), prodotto o punto campionato, pericolo
 * del piano HACCP (F-062) che la motiva, parametri con i criteri configurati dall'azienda
 * (nessun criterio precaricato), intervallo e preavviso (nessun default). `pericolo_testo` è la
 * fotografia del pericolo collegato (resta se il pericolo esce dalla bozza del piano: la FK
 * azzera solo `pericolo_id`). `ultimo_*` riassumono l'esito più recente. Si disattiva, non si
 * cancella.
 */
export const voceCampionamento = pgTable(
  'voce_campionamento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    nome: text('nome').notNull(),
    matrice: text('matrice').notNull(),
    /** Prodotto, punto o area campionati. */
    oggetto: text('oggetto').notNull(),
    pericoloId: uuid('pericolo_id'),
    pericoloTesto: text('pericolo_testo').notNull(),
    motivazione: text('motivazione'),
    /** `[{id, nome, metodo, criterio, fonte}]` (`schemaParametroAnalisi` di @haccp/shared). */
    parametri: jsonb('parametri').notNull().default([]),
    laboratorio: text('laboratorio'),
    /** `{ogni: number, unita: 'giorni' | 'settimane' | 'mesi'}` */
    intervallo: jsonb('intervallo'),
    prossimoIl: date('prossimo_il', { mode: 'string' }),
    preavvisoGiorni: integer('preavviso_giorni'),
    ultimoCampionamentoIl: date('ultimo_campionamento_il', { mode: 'string' }),
    ultimoEsito: text('ultimo_esito'),
    attiva: boolean('attiva').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('voce_campionamento_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'voce_campionamento_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    // In migrazione: ON DELETE SET NULL ("pericolo_id"), così il tenant resta valorizzato.
    foreignKey({
      name: 'voce_campionamento_pericolo_fk',
      columns: [t.tenantId, t.pericoloId],
      foreignColumns: [pericolo.tenantId, pericolo.id],
    }).onDelete('set null'),
    check(
      'voce_campionamento_matrice',
      sql`${t.matrice} IN ('alimento', 'superficie', 'acqua', 'ambiente')`,
    ),
    check(
      'voce_campionamento_preavviso',
      sql`${t.preavvisoGiorni} IS NULL OR ${t.preavvisoGiorni} BETWEEN 1 AND 365`,
    ),
    check(
      'voce_campionamento_esito',
      sql`${t.ultimoEsito} IS NULL OR ${t.ultimoEsito} IN ('soddisfacente', 'accettabile', 'non_soddisfacente', 'da_valutare')`,
    ),
    index('voce_campionamento_sede_idx').on(t.tenantId, t.sedeId),
    index('voce_campionamento_prossimo_idx').on(t.tenantId, t.prossimoIl),
  ],
);

/**
 * F-222: esito di un campionamento (registro): data, laboratorio, numero e file del referto,
 * risultati per parametro con il criterio in vigore fotografato e l'esito calcolato dal server
 * (o indicato a mano dove il criterio manca). Si aggiorna solo per completare la valutazione di
 * un esito "da valutare" o collegare la NC; mai cancellato da app_user.
 */
export const esitoAnalisi = pgTable(
  'esito_analisi',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    voceId: uuid('voce_id').notNull(),
    campionatoIl: date('campionato_il', { mode: 'string' }).notNull(),
    laboratorio: text('laboratorio').notNull(),
    numeroReferto: text('numero_referto'),
    refertoIl: date('referto_il', { mode: 'string' }),
    /** Referti di laboratorio: file (funzionalità registri) della stessa sede. */
    referti: uuid('referti')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** `[{parametroId, nome, criterio, valore, minoreDi, rilevato, testo, esito, manuale}]` */
    risultati: jsonb('risultati').notNull(),
    esito: text('esito').notNull(),
    note: text('note'),
    ncId: uuid('nc_id'),
    registratoDa: uuid('registrato_da')
      .notNull()
      .references(() => utente.id),
    valutatoDa: uuid('valutato_da').references(() => utente.id),
    valutatoIl: timestamp('valutato_il', { withTimezone: true }),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('esito_analisi_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'esito_analisi_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'esito_analisi_voce_fk',
      columns: [t.tenantId, t.voceId],
      foreignColumns: [voceCampionamento.tenantId, voceCampionamento.id],
    }),
    foreignKey({
      name: 'esito_analisi_nc_fk',
      columns: [t.tenantId, t.ncId],
      foreignColumns: [nonConformita.tenantId, nonConformita.id],
    }),
    check(
      'esito_analisi_esito',
      sql`${t.esito} IN ('soddisfacente', 'accettabile', 'non_soddisfacente', 'da_valutare')`,
    ),
    index('esito_analisi_voce_idx').on(t.voceId, t.campionatoIl),
    index('esito_analisi_sede_idx').on(t.tenantId, t.sedeId, t.campionatoIl),
  ],
);

/**
 * F-204: formato del codice lotto dell'azienda, uno per tipo (`produzione`; `materia_prima` per
 * F-240). Segnaposto in `@haccp/shared` (`lotti-produzione.ts`); nessun formato predefinito.
 */
export const formatoCodiceLotto = pgTable(
  'formato_codice_lotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    tipo: text('tipo').notNull(),
    formato: text('formato').notNull(),
    /** Quando il progressivo riparte da 1: `giorno`, `anno` o `mai`. */
    azzeramento: text('azzeramento').notNull(),
    /** Progressivo separato per ogni prodotto (il formato contiene il codice prodotto). */
    perProdotto: boolean('per_prodotto').notNull().default(false),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('formato_codice_lotto_tipo_key').on(t.tenantId, t.tipo),
    check('formato_codice_lotto_tipo', sql`${t.tipo} IN ('produzione', 'materia_prima')`),
    check('formato_codice_lotto_azzeramento', sql`${t.azzeramento} IN ('giorno', 'anno', 'mai')`),
    check('formato_codice_lotto_lunghezza', sql`char_length(${t.formato}) BETWEEN 1 AND 60`),
  ],
);

/**
 * F-204: progressivi dei codici lotto. `chiave` = periodo (giorno, anno o vuoto) più, se il
 * progressivo è per prodotto, la ricetta. Incremento atomico con INSERT … ON CONFLICT DO UPDATE.
 */
export const contatoreCodiceLotto = pgTable(
  'contatore_codice_lotto',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    tipo: text('tipo').notNull(),
    chiave: text('chiave').notNull(),
    valore: integer('valore').notNull(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('contatore_codice_lotto_key').on(t.tenantId, t.tipo, t.chiave),
    check('contatore_codice_lotto_tipo', sql`${t.tipo} IN ('produzione', 'materia_prima')`),
    check('contatore_codice_lotto_valore', sql`${t.valore} > 0`),
  ],
);

/** F-204: codice del prodotto (ricetta) per il segnaposto del codice lotto. */
export const codiceProdotto = pgTable(
  'codice_prodotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    codice: text('codice').notNull(),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('codice_prodotto_ricetta_key').on(t.tenantId, t.ricettaId),
    unique('codice_prodotto_codice_key').on(t.tenantId, t.codice),
    foreignKey({
      name: 'codice_prodotto_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    check('codice_prodotto_codice', sql`${t.codice} ~ '^[A-Za-z0-9._-]{1,20}$'`),
  ],
);

/**
 * F-204: lotto di produzione di un prodotto (ricetta) nella sede. Codice unico nell'azienda.
 * `stato` registrato; «esaurito» si ricava anche dal residuo (quantità − consumi).
 */
export const lottoProduzione = pgTable(
  'lotto_produzione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    ricettaId: uuid('ricetta_id').notNull(),
    codice: text('codice').notNull(),
    prodottoIl: date('prodotto_il', { mode: 'string' }).notNull(),
    scadenza: date('scadenza', { mode: 'string' }),
    tipoScadenza: text('tipo_scadenza'),
    quantita: numeric('quantita', { precision: 12, scale: 3, mode: 'number' }).notNull(),
    unita: text('unita').notNull(),
    confezioni: integer('confezioni'),
    linea: text('linea'),
    stato: text('stato').notNull().default('aperto'),
    note: text('note'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('lotto_produzione_tenant_id_id_key').on(t.tenantId, t.id),
    unique('lotto_produzione_codice_key').on(t.tenantId, t.codice),
    foreignKey({
      name: 'lotto_produzione_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'lotto_produzione_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    index('lotto_produzione_sede_idx').on(t.tenantId, t.sedeId, t.prodottoIl),
    index('lotto_produzione_ricetta_idx').on(t.tenantId, t.ricettaId),
    check(
      'lotto_produzione_stato',
      sql`${t.stato} IN ('aperto', 'rilasciato', 'bloccato', 'richiamato', 'esaurito')`,
    ),
    check(
      'lotto_produzione_tipo_scadenza',
      sql`${t.tipoScadenza} IS NULL OR ${t.tipoScadenza} IN ('scadenza', 'tmc')`,
    ),
    check('lotto_produzione_quantita', sql`${t.quantita} > 0`),
    check('lotto_produzione_unita', sql`${t.unita} IN ('kg', 'g', 'l', 'ml', 'pz', 'cartoni')`),
    check('lotto_produzione_confezioni', sql`${t.confezioni} IS NULL OR ${t.confezioni} > 0`),
    check('lotto_produzione_codice', sql`char_length(${t.codice}) BETWEEN 1 AND 60`),
  ],
);

/**
 * F-204: consumi di un lotto di produzione: un lotto di materia prima ricevuto (F-139) o un altro
 * lotto di produzione (semilavorato), con la quantità prelevata nell'unità del lotto consumato.
 * Si cancellano con il lotto che li ha prodotti (ripristino delle giacenze); un lotto già
 * consumato altrove non si cancella (FK senza cascade).
 */
export const lottoProduzioneConsumo = pgTable(
  'lotto_produzione_consumo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    lottoProduzioneId: uuid('lotto_produzione_id').notNull(),
    lottoId: uuid('lotto_id'),
    daLottoProduzioneId: uuid('da_lotto_produzione_id'),
    quantita: numeric('quantita', { precision: 12, scale: 3, mode: 'number' }).notNull(),
  },
  (t) => [
    foreignKey({
      name: 'lotto_produzione_consumo_lotto_produzione_fk',
      columns: [t.tenantId, t.lottoProduzioneId],
      foreignColumns: [lottoProduzione.tenantId, lottoProduzione.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'lotto_produzione_consumo_lotto_fk',
      columns: [t.tenantId, t.lottoId],
      foreignColumns: [lotto.tenantId, lotto.id],
    }),
    foreignKey({
      name: 'lotto_produzione_consumo_da_fk',
      columns: [t.tenantId, t.daLottoProduzioneId],
      foreignColumns: [lottoProduzione.tenantId, lottoProduzione.id],
    }),
    index('lotto_produzione_consumo_lotto_produzione_idx').on(t.lottoProduzioneId),
    index('lotto_produzione_consumo_lotto_idx').on(t.lottoId),
    index('lotto_produzione_consumo_da_idx').on(t.daLottoProduzioneId),
    check(
      'lotto_produzione_consumo_uno',
      sql`(${t.lottoId} IS NULL) <> (${t.daLottoProduzioneId} IS NULL)`,
    ),
    check(
      'lotto_produzione_consumo_non_se_stesso',
      sql`${t.daLottoProduzioneId} IS NULL OR ${t.daLottoProduzioneId} <> ${t.lottoProduzioneId}`,
    ),
    check('lotto_produzione_consumo_quantita', sql`${t.quantita} > 0`),
  ],
);

/**
 * F-210: bozza del manuale di autocontrollo della sede (una per sede): tipologia di attività
 * (etichetta di partenza, non normativa) e testo dei capitoli a testo libero. Il resto del
 * manuale si compone dai dati del sistema alla generazione; il PDF diventa una nuova versione
 * del manuale HACCP della sede (F-174: versioni, approvazione con firma, una sola in vigore).
 */
export const manualeAutocontrollo = pgTable(
  'manuale_autocontrollo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    tipologia: text('tipologia').notNull(),
    /** `{chiave del capitolo: testo}` (schemaTestiManuale di `@haccp/shared`). */
    capitoli: jsonb('capitoli').notNull().default({}),
    /** Versione dello scheletro dei capitoli usato alla creazione (VERSIONE_MODELLO_MANUALE). */
    modelloVersione: text('modello_versione').notNull(),
    /** Ultima richiesta di generazione del PDF (esportazione `manuale_autocontrollo`). */
    ultimoExportId: uuid('ultimo_export_id'),
    generatoIl: timestamp('generato_il', { withTimezone: true }),
    generatoDa: uuid('generato_da').references(() => utente.id),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('manuale_autocontrollo_tenant_id_id_key').on(t.tenantId, t.id),
    unique('manuale_autocontrollo_sede_key').on(t.tenantId, t.sedeId),
    foreignKey({
      name: 'manuale_autocontrollo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'manuale_autocontrollo_export_fk',
      columns: [t.tenantId, t.ultimoExportId],
      foreignColumns: [exportJob.tenantId, exportJob.id],
    }),
    check(
      'manuale_autocontrollo_tipologia',
      sql`${t.tipologia} IN ('ristorante', 'bar', 'gastronomia', 'laboratorio', 'negozio', 'produzione')`,
    ),
  ],
);

/**
 * F-205: clienti delle spedizioni (anagrafica aziendale, destinatari dei lotti spediti). Non sono
 * i "clienti" del consulente (F-023, le aziende seguite): email e telefono servono ai richiami.
 */
export const cliente = pgTable(
  'cliente',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ragioneSociale: text('ragione_sociale').notNull(),
    partitaIva: text('partita_iva'),
    indirizzo: text('indirizzo'),
    cap: text('cap'),
    citta: text('citta'),
    provincia: text('provincia'),
    nazione: text('nazione'),
    email: text('email'),
    telefono: text('telefono'),
    referente: text('referente'),
    note: text('note'),
    attivo: boolean('attivo').notNull().default(true),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('cliente_tenant_id_id_key').on(t.tenantId, t.id),
    index('cliente_nome_idx').on(t.tenantId, t.ragioneSociale),
    check('cliente_ragione_sociale', sql`char_length(${t.ragioneSociale}) BETWEEN 1 AND 200`),
  ],
);

/**
 * F-205: spedizione dalla sede a un cliente (data, documento di trasporto, note), con le righe
 * dei lotti di produzione spediti. Le quantità spedite scalano il residuo del lotto.
 */
export const spedizione = pgTable(
  'spedizione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    clienteId: uuid('cliente_id').notNull(),
    speditaIl: date('spedita_il', { mode: 'string' }).notNull(),
    /** Numero del documento di trasporto (DDT) o della fattura accompagnatoria. */
    documento: text('documento'),
    note: text('note'),
    creatoDa: uuid('creato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('spedizione_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'spedizione_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'spedizione_cliente_fk',
      columns: [t.tenantId, t.clienteId],
      foreignColumns: [cliente.tenantId, cliente.id],
    }),
    index('spedizione_sede_idx').on(t.tenantId, t.sedeId, t.speditaIl),
    index('spedizione_cliente_idx').on(t.tenantId, t.clienteId),
  ],
);

/** F-205: lotto di produzione spedito (quantità nell'unità del lotto). */
export const spedizioneRiga = pgTable(
  'spedizione_riga',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    spedizioneId: uuid('spedizione_id').notNull(),
    lottoProduzioneId: uuid('lotto_produzione_id').notNull(),
    quantita: numeric('quantita', { precision: 12, scale: 3, mode: 'number' }).notNull(),
  },
  (t) => [
    unique('spedizione_riga_lotto_key').on(t.spedizioneId, t.lottoProduzioneId),
    foreignKey({
      name: 'spedizione_riga_spedizione_fk',
      columns: [t.tenantId, t.spedizioneId],
      foreignColumns: [spedizione.tenantId, spedizione.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'spedizione_riga_lotto_fk',
      columns: [t.tenantId, t.lottoProduzioneId],
      foreignColumns: [lottoProduzione.tenantId, lottoProduzione.id],
    }),
    index('spedizione_riga_lotto_idx').on(t.lottoProduzioneId),
    check('spedizione_riga_quantita', sql`${t.quantita} > 0`),
  ],
);

/**
 * F-206: blocco di un lotto ricevuto (richiamo o sospetto): finché la riga esiste il lotto non si
 * usa in produzione né nelle preparazioni. Lo sblocco cancella la riga (resta nell'audit).
 */
export const lottoBlocco = pgTable(
  'lotto_blocco',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    lottoId: uuid('lotto_id').notNull(),
    motivo: text('motivo').notNull(),
    bloccatoDa: uuid('bloccato_da')
      .notNull()
      .references(() => utente.id),
    bloccatoIl: timestamp('bloccato_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('lotto_blocco_lotto_key').on(t.tenantId, t.lottoId),
    foreignKey({
      name: 'lotto_blocco_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'lotto_blocco_lotto_fk',
      columns: [t.tenantId, t.lottoId],
      foreignColumns: [lotto.tenantId, lotto.id],
    }),
    check('lotto_blocco_motivo', sql`char_length(${t.motivo}) BETWEEN 1 AND 500`),
  ],
);

/**
 * F-240: codice di una materia prima per il segnaposto `{PROD}` del codice lotto interno (come
 * `codice_prodotto` di F-204). Unico nell'azienda.
 */
export const codiceMateriaPrima = pgTable(
  'codice_materia_prima',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    materiaPrimaId: uuid('materia_prima_id').notNull(),
    codice: text('codice').notNull(),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('codice_materia_prima_materia_key').on(t.tenantId, t.materiaPrimaId),
    unique('codice_materia_prima_codice_key').on(t.tenantId, t.codice),
    foreignKey({
      name: 'codice_materia_prima_materia_fk',
      columns: [t.tenantId, t.materiaPrimaId],
      foreignColumns: [materiaPrima.tenantId, materiaPrima.id],
    }),
    check('codice_materia_prima_codice', sql`${t.codice} ~ '^[A-Za-z0-9._-]{1,20}$'`),
  ],
);

/**
 * F-240: codice lotto interno di un lotto ricevuto, indicato a mano o generato all'arrivo dal
 * formato dell'azienda (`formato_codice_lotto` di tipo `materia_prima`). Unico nell'azienda; il
 * lotto del fornitore (`lotto.codice`) resta ripetibile. Non si modifica né si cancella.
 */
export const lottoInterno = pgTable(
  'lotto_interno',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    lottoId: uuid('lotto_id').notNull(),
    codice: text('codice').notNull(),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('lotto_interno_lotto_key').on(t.tenantId, t.lottoId),
    unique('lotto_interno_codice_key').on(t.tenantId, t.codice),
    foreignKey({
      name: 'lotto_interno_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'lotto_interno_lotto_fk',
      columns: [t.tenantId, t.lottoId],
      foreignColumns: [lotto.tenantId, lotto.id],
    }),
    check('lotto_interno_codice', sql`char_length(${t.codice}) BETWEEN 1 AND 60`),
  ],
);

/**
 * F-244: registro di simulazioni di richiamo, ritiri (B2B) e richiami al consumatore della sede.
 * L'albero di tracciabilità (F-206) è salvato all'apertura: il report resta quello del momento.
 * Ritiro e richiamo bloccano i lotti coinvolti; la simulazione misura il tempo fino alla chiusura.
 */
export const richiamo = pgTable(
  'richiamo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    tipo: text('tipo').notNull(),
    lottoId: uuid('lotto_id'),
    lottoProduzioneId: uuid('lotto_produzione_id'),
    origineCodice: text('origine_codice').notNull(),
    motivo: text('motivo').notNull(),
    albero: jsonb('albero').notNull(),
    lottiBloccati: integer('lotti_bloccati').notNull().default(0),
    apertoDa: uuid('aperto_da')
      .notNull()
      .references(() => utente.id),
    apertoIl: timestamp('aperto_il', { withTimezone: true }).notNull().defaultNow(),
    chiusoDa: uuid('chiuso_da').references(() => utente.id),
    chiusoIl: timestamp('chiuso_il', { withTimezone: true }),
    esito: text('esito'),
  },
  (t) => [
    foreignKey({
      name: 'richiamo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'richiamo_lotto_fk',
      columns: [t.tenantId, t.lottoId],
      foreignColumns: [lotto.tenantId, lotto.id],
    }),
    foreignKey({
      name: 'richiamo_lotto_produzione_fk',
      columns: [t.tenantId, t.lottoProduzioneId],
      foreignColumns: [lottoProduzione.tenantId, lottoProduzione.id],
    }),
    check('richiamo_tipo', sql`${t.tipo} IN ('simulazione', 'ritiro', 'richiamo')`),
    check('richiamo_origine', sql`(${t.lottoId} IS NULL) <> (${t.lottoProduzioneId} IS NULL)`),
    check('richiamo_motivo', sql`char_length(${t.motivo}) BETWEEN 1 AND 500`),
    check('richiamo_esito', sql`${t.esito} IS NULL OR char_length(${t.esito}) <= 2000`),
    check('richiamo_chiusura', sql`(${t.chiusoIl} IS NULL) = (${t.chiusoDa} IS NULL)`),
    index('richiamo_sede_idx').on(t.tenantId, t.sedeId, t.apertoIl),
  ],
);

/**
 * F-207: parametri del food cost di un prodotto (aziendali). Tutti facoltativi e senza valori
 * predefiniti: li inserisce l'azienda. Importi in euro, percentuali 0–100 (margine < 100).
 */
export const foodCostProdotto = pgTable(
  'food_cost_prodotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    manodoperaKg: numeric('manodopera_kg', { precision: 12, scale: 4, mode: 'number' }),
    energiaKg: numeric('energia_kg', { precision: 12, scale: 4, mode: 'number' }),
    speseGeneraliPerc: numeric('spese_generali_perc', { precision: 6, scale: 2, mode: 'number' }),
    imballoPezzo: numeric('imballo_pezzo', { precision: 12, scale: 4, mode: 'number' }),
    etichettaPezzo: numeric('etichetta_pezzo', { precision: 12, scale: 4, mode: 'number' }),
    margineObiettivoPerc: numeric('margine_obiettivo_perc', {
      precision: 6,
      scale: 2,
      mode: 'number',
    }),
    ivaPerc: numeric('iva_perc', { precision: 6, scale: 2, mode: 'number' }),
    prezzoAttuale: numeric('prezzo_attuale', { precision: 12, scale: 4, mode: 'number' }),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('food_cost_prodotto_ricetta_key').on(t.tenantId, t.ricettaId),
    foreignKey({
      name: 'food_cost_prodotto_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    check(
      'food_cost_prodotto_importi',
      sql`(${t.manodoperaKg} IS NULL OR ${t.manodoperaKg} >= 0) AND (${t.energiaKg} IS NULL OR ${t.energiaKg} >= 0) AND (${t.imballoPezzo} IS NULL OR ${t.imballoPezzo} >= 0) AND (${t.etichettaPezzo} IS NULL OR ${t.etichettaPezzo} >= 0) AND (${t.prezzoAttuale} IS NULL OR ${t.prezzoAttuale} >= 0)`,
    ),
    check(
      'food_cost_prodotto_percentuali',
      sql`(${t.speseGeneraliPerc} IS NULL OR ${t.speseGeneraliPerc} BETWEEN 0 AND 1000) AND (${t.margineObiettivoPerc} IS NULL OR (${t.margineObiettivoPerc} >= 0 AND ${t.margineObiettivoPerc} < 100)) AND (${t.ivaPerc} IS NULL OR ${t.ivaPerc} BETWEEN 0 AND 100)`,
    ),
  ],
);

/**
 * F-207: costo d'acquisto di un lotto ricevuto (per unità: kg, l o pz), scritto all'arrivo. Il
 * più recente di una materia prima è il suo «prezzo dall'ultimo arrivo».
 */
export const lottoCosto = pgTable(
  'lotto_costo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    lottoId: uuid('lotto_id').notNull(),
    costoUnitario: numeric('costo_unitario', { precision: 12, scale: 4, mode: 'number' }).notNull(),
    unita: text('unita').notNull(),
    creatoIl: creatoIl(),
  },
  (t) => [
    unique('lotto_costo_lotto_key').on(t.tenantId, t.lottoId),
    foreignKey({
      name: 'lotto_costo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'lotto_costo_lotto_fk',
      columns: [t.tenantId, t.lottoId],
      foreignColumns: [lotto.tenantId, lotto.id],
    }),
    check('lotto_costo_importo', sql`${t.costoUnitario} >= 0`),
    check('lotto_costo_unita', sql`${t.unita} IN ('kg', 'l', 'pz')`),
  ],
);

/**
 * F-209: tipi di emergenza dell'azienda (docs/ricerche/F-209-emergenze.md): nome, passi
 * (checklist scritta dall'azienda), contatti, gravità della NC, ruoli da avvisare, collegamento
 * alla tracciabilità. Nessuna procedura precaricata.
 */
export const emergenzaTipo = pgTable(
  'emergenza_tipo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    descrizione: text('descrizione'),
    /** `[{testo, responsabile}]`. */
    passi: jsonb('passi').notNull().default([]),
    contatti: text('contatti'),
    gravitaId: uuid('gravita_id'),
    /** Ruoli da avvisare all'attivazione. */
    ruoliAvviso: text('ruoli_avviso').array().notNull().default([]),
    tracciabilita: boolean('tracciabilita').notNull().default(false),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('emergenza_tipo_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'emergenza_tipo_gravita_fk',
      columns: [t.tenantId, t.gravitaId],
      foreignColumns: [gravitaNc.tenantId, gravitaNc.id],
    }),
    check('emergenza_tipo_nome', sql`char_length(${t.nome}) BETWEEN 1 AND 100`),
  ],
);

/**
 * F-209: emergenza attivata in una sede. Tipo, passi, contatti e collegamento alla tracciabilità
 * sono copiati all'attivazione (il report resta quello anche se il tipo cambia). Apre una NC.
 */
export const emergenza = pgTable(
  'emergenza',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    tipoId: uuid('tipo_id').notNull(),
    nomeTipo: text('nome_tipo').notNull(),
    passi: jsonb('passi').notNull(),
    contatti: text('contatti'),
    tracciabilita: boolean('tracciabilita').notNull(),
    motivo: text('motivo').notNull(),
    ncId: uuid('nc_id'),
    attivataDa: uuid('attivata_da')
      .notNull()
      .references(() => utente.id),
    attivataIl: timestamp('attivata_il', { withTimezone: true }).notNull().defaultNow(),
    chiusaDa: uuid('chiusa_da').references(() => utente.id),
    chiusaIl: timestamp('chiusa_il', { withTimezone: true }),
    esito: text('esito'),
  },
  (t) => [
    unique('emergenza_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'emergenza_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'emergenza_tipo_fk',
      columns: [t.tenantId, t.tipoId],
      foreignColumns: [emergenzaTipo.tenantId, emergenzaTipo.id],
    }),
    foreignKey({
      name: 'emergenza_nc_fk',
      columns: [t.tenantId, t.ncId],
      foreignColumns: [nonConformita.tenantId, nonConformita.id],
    }),
    check('emergenza_motivo', sql`char_length(${t.motivo}) BETWEEN 1 AND 500`),
    check('emergenza_esito', sql`${t.esito} IS NULL OR char_length(${t.esito}) <= 2000`),
    check('emergenza_chiusura', sql`(${t.chiusaIl} IS NULL) = (${t.chiusaDa} IS NULL)`),
    index('emergenza_sede_idx').on(t.tenantId, t.sedeId, t.attivataIl),
  ],
);

/** F-209: timeline dell'emergenza (solo aggiunte): chi ha fatto cosa e quando, con le foto. */
export const emergenzaEvento = pgTable(
  'emergenza_evento',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    emergenzaId: uuid('emergenza_id').notNull(),
    il: timestamp('il', { withTimezone: true }).notNull().defaultNow(),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    tipo: text('tipo').notNull(),
    passo: integer('passo'),
    testo: text('testo'),
    fileId: uuid('file_id'),
  },
  (t) => [
    foreignKey({
      name: 'emergenza_evento_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'emergenza_evento_emergenza_fk',
      columns: [t.tenantId, t.emergenzaId],
      foreignColumns: [emergenza.tenantId, emergenza.id],
    }),
    foreignKey({
      name: 'emergenza_evento_file_fk',
      columns: [t.tenantId, t.fileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    check(
      'emergenza_evento_tipo',
      sql`${t.tipo} IN ('attivazione', 'passo', 'nota', 'foto', 'chiusura')`,
    ),
    check('emergenza_evento_testo', sql`${t.testo} IS NULL OR char_length(${t.testo}) <= 2000`),
    index('emergenza_evento_idx').on(t.tenantId, t.emergenzaId, t.il),
  ],
);

/**
 * F-238 (corsia A): testo scritto nel software di un documento dell'archivio (F-055). Il
 * contenuto è JSON a blocchi validato dall'api (mai HTML); ogni salvataggio diventa una versione
 * con il file Word generato (`versione_id`). `bozza` è il salvataggio automatico non ancora
 * versionato. Sede come il documento (nulla = aziendale).
 */
export const documentoTesto = pgTable(
  'documento_testo',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id'),
    documentoId: uuid('documento_id').notNull(),
    contenuto: jsonb('contenuto').notNull(),
    versioneId: uuid('versione_id'),
    bozza: jsonb('bozza'),
    bozzaIl: timestamp('bozza_il', { withTimezone: true }),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    primaryKey({ name: 'documento_testo_pkey', columns: [t.tenantId, t.documentoId] }),
    foreignKey({
      name: 'documento_testo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'documento_testo_documento_fk',
      columns: [t.tenantId, t.documentoId],
      foreignColumns: [documento.tenantId, documento.id],
    }),
    foreignKey({
      name: 'documento_testo_versione_fk',
      columns: [t.tenantId, t.versioneId],
      foreignColumns: [documentoVersione.tenantId, documentoVersione.id],
    }),
    check('documento_testo_bozza', sql`(${t.bozza} IS NULL) = (${t.bozzaIl} IS NULL)`),
  ],
);

/**
 * F-249 (corsia A): avviso al consumatore di un richiamo (F-244) e avviso di revoca, sul «Modello
 * standard per i richiami» del Ministero della Salute (Allegato 2 della nota DGISAN-47556 del
 * 15/12/2016, docs/ricerche/F-244-richiami.md). Uno per tipo e richiamo; si modifica e si stampa,
 * non si cancella. `campi`: i campi testuali del modello; le foto (almeno una per stampare) sono
 * file dell'archivio con funzionalità `richiami`. Il software non pubblica né invia nulla.
 */
export const avvisoRichiamo = pgTable(
  'avviso_richiamo',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    richiamoId: uuid('richiamo_id')
      .notNull()
      .references(() => richiamo.id),
    tipo: text('tipo').notNull(),
    campi: jsonb('campi').notNull().default({}),
    foto1FileId: uuid('foto_1_file_id'),
    foto2FileId: uuid('foto_2_file_id'),
    canali: jsonb('canali').notNull().default([]),
    promemoria: jsonb('promemoria').notNull().default([]),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    aggiornatoIl: timestamp('aggiornato_il', { withTimezone: true }).notNull().defaultNow(),
    stampe: integer('stampe').notNull().default(0),
    ultimaStampaIl: timestamp('ultima_stampa_il', { withTimezone: true }),
  },
  (t) => [
    unique('avviso_richiamo_tipo_key').on(t.tenantId, t.richiamoId, t.tipo),
    foreignKey({
      name: 'avviso_richiamo_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'avviso_richiamo_foto_1_fk',
      columns: [t.tenantId, t.foto1FileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    foreignKey({
      name: 'avviso_richiamo_foto_2_fk',
      columns: [t.tenantId, t.foto2FileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    check('avviso_richiamo_tipo', sql`${t.tipo} IN ('richiamo', 'revoca')`),
    check('avviso_richiamo_stampe', sql`(${t.stampe} = 0) = (${t.ultimaStampaIl} IS NULL)`),
  ],
);

/**
 * F-226: planimetria di un locale (una per locale) con attrezzature, punti di controllo, note e
 * frecce di flusso. Coordinate normalizzate 0–1 sull'immagine (o su un foglio bianco senza
 * immagine); `proporzione` = altezza/larghezza dell'immagine. Marcatori e flussi sono un unico
 * disegno validato dall'api (`schemaDisegnoPlanimetria` di `@haccp/shared`). Mai cancellata da
 * `app_user`: si svuota.
 */
export const planimetriaLocale = pgTable(
  'planimetria_locale',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    localeId: uuid('locale_id').notNull(),
    /** Immagine della pianta (tabella `file`, PNG/JPEG/WebP della stessa sede), facoltativa. */
    fileId: uuid('file_id'),
    proporzione: numeric('proporzione', { precision: 6, scale: 4, mode: 'number' }).notNull(),
    marcatori: jsonb('marcatori').notNull().default([]),
    flussi: jsonb('flussi').notNull().default([]),
    note: text('note'),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('planimetria_locale_tenant_id_id_key').on(t.tenantId, t.id),
    unique('planimetria_locale_locale_key').on(t.tenantId, t.localeId),
    foreignKey({
      name: 'planimetria_locale_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'planimetria_locale_locale_fk',
      columns: [t.tenantId, t.localeId],
      foreignColumns: [locale.tenantId, locale.id],
    }),
    foreignKey({
      name: 'planimetria_locale_file_fk',
      columns: [t.tenantId, t.fileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    index('planimetria_locale_sede_idx').on(t.tenantId, t.sedeId),
    check(
      'planimetria_locale_proporzione',
      sql`${t.proporzione} >= 0.1 AND ${t.proporzione} <= 10`,
    ),
  ],
);

/**
 * F-232: configurazione della qualifica fornitori dell'azienda (una riga per tenant, facoltativa:
 * senza riga la qualifica è spenta). Nessun default normativo: tipi, soglia NC, intervallo di
 * rivalutazione e preavviso restano vuoti finché l'azienda non li decide
 * (docs/ricerche/F-232-qualifica-fornitori.md, "Cosa NON fissano").
 */
export const qualificaFornitoriConfig = pgTable(
  'qualifica_fornitori_config',
  {
    tenantId: uuid('tenant_id')
      .primaryKey()
      .references(() => tenant.id),
    attiva: boolean('attiva').notNull().default(false),
    tipiFornitore: text('tipi_fornitore')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Lo stato «con riserva» è facoltativo. */
    conRiserva: boolean('con_riserva').notNull().default(true),
    /** Ricevimento da fornitore sospeso o non qualificato: `avviso` (default) o `blocco`. */
    azioneRicevimento: text('azione_ricevimento').notNull().default('avviso'),
    /** NC dall'ultima valutazione oltre cui si propone un riesame (nullo = mai). */
    sogliaNcRiesame: integer('soglia_nc_riesame'),
    /** `{ogni, unita}` come le manutenzioni; nullo = nessuna rivalutazione periodica. */
    rivalutazioneIntervallo: jsonb('rivalutazione_intervallo'),
    preavvisoRivalutazioneGiorni: integer('preavviso_rivalutazione_giorni'),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    check('qualifica_fornitori_config_azione', sql`${t.azioneRicevimento} IN ('avviso', 'blocco')`),
    check(
      'qualifica_fornitori_config_soglia',
      sql`${t.sogliaNcRiesame} IS NULL OR ${t.sogliaNcRiesame} BETWEEN 1 AND 1000`,
    ),
    check(
      'qualifica_fornitori_config_preavviso',
      sql`${t.preavvisoRivalutazioneGiorni} IS NULL OR ${t.preavvisoRivalutazioneGiorni} BETWEEN 1 AND 365`,
    ),
  ],
);

/**
 * F-232: catalogo dei criteri di qualifica dell'azienda. I criteri di esempio (`esempio`) nascono
 * disattivati: li attiva l'utente. Non si cancellano, si disattivano (le valutazioni ne tengono
 * una fotografia).
 */
export const criterioQualifica = pgTable(
  'criterio_qualifica',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    descrizione: text('descrizione'),
    /** `si_no` | `punteggio` (scala 0…`punteggio_max`) | `documento` (categoria richiesta). */
    tipoRisposta: text('tipo_risposta').notNull(),
    punteggioMax: integer('punteggio_max'),
    categoriaDocumentoId: uuid('categoria_documento_id'),
    obbligatorio: boolean('obbligatorio').notNull().default(false),
    /** Tipi di fornitore a cui si applica (vuoto = a tutti). */
    tipiFornitore: text('tipi_fornitore')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    fonte: text('fonte'),
    esempio: boolean('esempio').notNull().default(false),
    attivo: boolean('attivo').notNull().default(true),
    ordine: integer('ordine').notNull().default(0),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('criterio_qualifica_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'criterio_qualifica_categoria_fk',
      columns: [t.tenantId, t.categoriaDocumentoId],
      foreignColumns: [categoriaDocumento.tenantId, categoriaDocumento.id],
    }),
    check('criterio_qualifica_tipo', sql`${t.tipoRisposta} IN ('si_no', 'punteggio', 'documento')`),
    check(
      'criterio_qualifica_punteggio',
      sql`(${t.tipoRisposta} = 'punteggio') = (${t.punteggioMax} IS NOT NULL) AND (${t.punteggioMax} IS NULL OR ${t.punteggioMax} BETWEEN 1 AND 100)`,
    ),
    check(
      'criterio_qualifica_documento',
      sql`${t.tipoRisposta} <> 'documento' OR ${t.categoriaDocumentoId} IS NOT NULL`,
    ),
  ],
);

/**
 * F-232: storico delle valutazioni di un fornitore. Ogni cambio di stato ha motivazione
 * obbligatoria e la fotografia degli esiti dei criteri; immutabile (solo SELECT/INSERT).
 */
export const valutazioneFornitore = pgTable(
  'valutazione_fornitore',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    fornitoreId: uuid('fornitore_id').notNull(),
    statoPrecedente: text('stato_precedente'),
    stato: text('stato').notNull(),
    motivazione: text('motivazione').notNull(),
    /** `[{criterioId, nome, tipoRisposta, valore, nota}]` al momento della valutazione. */
    esiti: jsonb('esiti').notNull().default([]),
    /** NC del fornitore dall'ultima valutazione (fotografia). */
    ncPeriodo: integer('nc_periodo'),
    prossimaRivalutazioneIl: date('prossima_rivalutazione_il', { mode: 'string' }),
    valutatoDa: uuid('valutato_da')
      .notNull()
      .references(() => utente.id),
    valutatoIl: timestamp('valutato_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('valutazione_fornitore_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'valutazione_fornitore_fornitore_fk',
      columns: [t.tenantId, t.fornitoreId],
      foreignColumns: [fornitore.tenantId, fornitore.id],
    }),
    check(
      'valutazione_fornitore_stato',
      sql`${t.stato} IN ('da_valutare', 'qualificato', 'qualificato_con_riserva', 'sospeso', 'non_qualificato')`,
    ),
    check('valutazione_fornitore_motivazione', sql`length(trim(${t.motivazione})) > 0`),
    index('valutazione_fornitore_idx').on(t.tenantId, t.fornitoreId, t.valutatoIl),
  ],
);

/**
 * F-233: impostazioni della cultura della sicurezza alimentare per sede (una riga per sede,
 * creata alla prima modifica). Il questionario al personale è facoltativo e spento di default
 * (docs/ricerche/F-233-cultura-sicurezza-alimentare.md, "Cosa NON fissano").
 */
export const culturaImpostazioni = pgTable(
  'cultura_impostazioni',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    questionarioAttivo: boolean('questionario_attivo').notNull().default(false),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('cultura_impostazioni_tenant_id_id_key').on(t.tenantId, t.id),
    unique('cultura_impostazioni_sede_key').on(t.tenantId, t.sedeId),
    foreignKey({
      name: 'cultura_impostazioni_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
  ],
);

/** Componenti della cultura (lettere del cap. XI bis): stessi valori di `@haccp/shared`. */
const COMPONENTI_CULTURA_SQL = sql.raw(
  "('impegno', 'ruolo_guida', 'consapevolezza', 'comunicazione', 'risorse', 'ruoli', 'modifiche', 'verifica_controlli', 'formazione_supervisione', 'requisiti_normativi', 'miglioramento')",
);

/**
 * F-233: evidenza della cultura della sicurezza alimentare registrata dalla sede (riunione,
 * affiancamento, investimento…). Tipo libero (esempi in `@haccp/shared`, prassi e non obbligo);
 * `medie` solo per un questionario, con il questionario attivo. Si modifica e si elimina in modo
 * logico (`eliminata_il`), mai cancellata da app_user.
 */
export const evidenzaCultura = pgTable(
  'evidenza_cultura',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    data: date('data', { mode: 'string' }).notNull(),
    componente: text('componente').notNull(),
    tipo: text('tipo').notNull(),
    descrizione: text('descrizione').notNull(),
    partecipanti: text('partecipanti'),
    /** Medie (1–5) per componente di un questionario facoltativo: nessuna soglia. */
    medie: jsonb('medie'),
    allegati: uuid('allegati')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    registratoDa: uuid('registrato_da')
      .notNull()
      .references(() => utente.id),
    eliminataIl: timestamp('eliminata_il', { withTimezone: true }),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('evidenza_cultura_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'evidenza_cultura_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check('evidenza_cultura_componente', sql`${t.componente} IN ${COMPONENTI_CULTURA_SQL}`),
    index('evidenza_cultura_sede_idx').on(t.tenantId, t.sedeId, t.data),
  ],
);

/**
 * F-233: comunicazione al personale della sede (tutti o i ruoli indicati). La presa visione è
 * facoltativa (nessuna fonte la richiede); la notifica ai destinatari solo se chiesta.
 */
export const comunicazionePersonale = pgTable(
  'comunicazione_personale',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    titolo: text('titolo').notNull(),
    testo: text('testo').notNull(),
    componente: text('componente').notNull().default('comunicazione'),
    /** Ruoli destinatari; vuoto = tutto il personale della sede. */
    destinatariRuoli: text('destinatari_ruoli')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    presaVisione: boolean('presa_visione').notNull().default(false),
    notifica: boolean('notifica').notNull().default(false),
    allegati: uuid('allegati')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    pubblicataDa: uuid('pubblicata_da')
      .notNull()
      .references(() => utente.id),
    pubblicataIl: timestamp('pubblicata_il', { withTimezone: true }).notNull().defaultNow(),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('comunicazione_personale_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'comunicazione_personale_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    check('comunicazione_personale_componente', sql`${t.componente} IN ${COMPONENTI_CULTURA_SQL}`),
    index('comunicazione_personale_sede_idx').on(t.tenantId, t.sedeId, t.pubblicataIl),
  ],
);

/** F-233: presa visione di una comunicazione (una per utente; solo aggiunta). */
export const presaVisioneComunicazione = pgTable(
  'presa_visione_comunicazione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    comunicazioneId: uuid('comunicazione_id').notNull(),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    lettaIl: timestamp('letta_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('presa_visione_comunicazione_key').on(t.comunicazioneId, t.utenteId),
    foreignKey({
      name: 'presa_visione_comunicazione_fk',
      columns: [t.tenantId, t.comunicazioneId],
      foreignColumns: [comunicazionePersonale.tenantId, comunicazionePersonale.id],
    }),
    foreignKey({
      name: 'presa_visione_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
  ],
);

/**
 * F-233: segnalazione di una deviazione o di un problema da parte del personale (cap. XI bis,
 * p. 1 d). Chi gestisce la sede la segna come gestita o la trasforma in NC (origine `manuale`).
 */
export const segnalazionePersonale = pgTable(
  'segnalazione_personale',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    testo: text('testo').notNull(),
    autoreId: uuid('autore_id')
      .notNull()
      .references(() => utente.id),
    stato: text('stato').notNull().default('aperta'),
    ncId: uuid('nc_id'),
    notaGestione: text('nota_gestione'),
    gestitaDa: uuid('gestita_da').references(() => utente.id),
    gestitaIl: timestamp('gestita_il', { withTimezone: true }),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('segnalazione_personale_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'segnalazione_personale_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'segnalazione_personale_nc_fk',
      columns: [t.tenantId, t.ncId],
      foreignColumns: [nonConformita.tenantId, nonConformita.id],
    }),
    check('segnalazione_personale_stato', sql`${t.stato} IN ('aperta', 'gestita', 'nc')`),
    check('segnalazione_personale_nc', sql`(${t.stato} = 'nc') = (${t.ncId} IS NOT NULL)`),
    index('segnalazione_personale_sede_idx').on(t.tenantId, t.sedeId, t.stato),
  ],
);

/**
 * F-241: scorta minima di una materia prima in una sede, decisa dall'azienda (nessun default).
 * La giacenza si confronta solo con i lotti non esauriti nella stessa unità. Togliere il minimo
 * cancella la riga (storia nell'audit).
 */
export const scortaMinimaMateria = pgTable(
  'scorta_minima_materia',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    materiaPrimaId: uuid('materia_prima_id').notNull(),
    minimo: numeric('minimo', { precision: 12, scale: 3, mode: 'number' }).notNull(),
    unita: text('unita').notNull(),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('scorta_minima_materia_tenant_id_id_key').on(t.tenantId, t.id),
    unique('scorta_minima_materia_key').on(t.tenantId, t.sedeId, t.materiaPrimaId),
    foreignKey({
      name: 'scorta_minima_materia_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'scorta_minima_materia_materia_fk',
      columns: [t.tenantId, t.materiaPrimaId],
      foreignColumns: [materiaPrima.tenantId, materiaPrima.id],
    }),
    check('scorta_minima_materia_minimo', sql`${t.minimo} > 0`),
    check('scorta_minima_materia_unita', sql`length(trim(${t.unita})) > 0`),
  ],
);

/**
 * F-106: durata di conservazione decisa dall'azienda per una categoria di dati (mesi). Nessun
 * default normativo (docs/ricerche/F-106-conservazione-dati.md): `mesi` vuoto = conservazione
 * illimitata. La durata non cancella nulla: serve al report «oltre il periodo di conservazione».
 */
export const conservazioneDati = pgTable(
  'conservazione_dati',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    /** Chiave di `CATEGORIE_CONSERVAZIONE` (@haccp/shared). */
    categoria: text('categoria').notNull(),
    mesi: integer('mesi'),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('conservazione_dati_tenant_id_id_key').on(t.tenantId, t.id),
    unique('conservazione_dati_categoria_key').on(t.tenantId, t.categoria),
    check(
      'conservazione_dati_categoria',
      sql`${t.categoria} IN ('registrazioni', 'non_conformita', 'piano', 'tracciabilita', 'documenti', 'formazione', 'audit')`,
    ),
    check('conservazione_dati_mesi', sql`${t.mesi} IS NULL OR ${t.mesi} BETWEEN 1 AND 1200`),
  ],
);

/**
 * F-407: intervalli «valore poco plausibile» (F-400) decisi dall'azienda, uno per chiave
 * (`CHIAVI_PLAUSIBILITA` di @haccp/shared): template di registro per le temperature in °C,
 * `altri` per i registri personalizzati, `date` per i giorni prima/dopo oggi. `min` e `max`
 * vuoti = si usa il valore di esempio. Non sono limiti HACCP: servono solo a notare un errore
 * di battitura.
 */
export const intervalloPlausibilita = pgTable(
  'intervallo_plausibilita',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    chiave: text('chiave').notNull(),
    min: numeric('min', { precision: 8, scale: 1, mode: 'number' }),
    max: numeric('max', { precision: 8, scale: 1, mode: 'number' }),
    aggiornatoDa: uuid('aggiornato_da')
      .notNull()
      .references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('intervallo_plausibilita_tenant_id_id_key').on(t.tenantId, t.id),
    unique('intervallo_plausibilita_chiave_key').on(t.tenantId, t.chiave),
    check(
      'intervallo_plausibilita_chiave',
      sql`${t.chiave} IN ('temperatura', 'ricevimento', 'cottura_raffreddamento', 'abbattimento', 'scongelamento', 'mantenimento', 'trasporto', 'altri', 'date')`,
    ),
    check(
      'intervallo_plausibilita_valori',
      sql`(${t.min} IS NULL AND ${t.max} IS NULL) OR (${t.min} IS NOT NULL AND ${t.max} IS NOT NULL AND ${t.min} < ${t.max})`,
    ),
  ],
);

/**
 * F-436: verbale di una visita (di solito del consulente) in una sede: presenti, punti
 * verificati, rilievi `[{id, testo, ncId?}]` (un rilievo può aprire una NC) e azioni concordate
 * `[{id, descrizione, responsabile, scadenza, rilievoId?, fattaIl?}]`. In bozza si modifica; da
 * chiuso il trigger `verbale_visita_chiuso` lascia cambiare solo `fattaIl` delle azioni. Mai
 * cancellato: resta all'azienda anche se il consulente non ne fa più parte.
 */
export const verbaleVisita = pgTable(
  'verbale_visita',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    dataVisita: date('data_visita', { mode: 'string' }).notNull(),
    presenti: text('presenti'),
    puntiVerificati: text('punti_verificati'),
    rilievi: jsonb('rilievi').notNull().default([]),
    azioni: jsonb('azioni').notNull().default([]),
    note: text('note'),
    stato: text('stato').notNull().default('bozza'),
    redattoDa: uuid('redatto_da')
      .notNull()
      .references(() => utente.id),
    chiusoIl: timestamp('chiuso_il', { withTimezone: true }),
    chiusoDa: uuid('chiuso_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('verbale_visita_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'verbale_visita_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    index('verbale_visita_sede_idx').on(t.tenantId, t.sedeId, t.dataVisita),
    check('verbale_visita_stato', sql`${t.stato} IN ('bozza', 'chiuso')`),
    check(
      'verbale_visita_chiusura',
      sql`(${t.stato} = 'chiuso') = (${t.chiusoIl} IS NOT NULL AND ${t.chiusoDa} IS NOT NULL)`,
    ),
    check(
      'verbale_visita_elenchi',
      sql`jsonb_typeof(${t.rilievi}) = 'array' AND jsonb_typeof(${t.azioni}) = 'array'`,
    ),
  ],
);

// ── fine corsia A ──
// ── corsia B ──

/**
 * F-300: composizione di una ricetta. Ogni riga è una materia prima oppure un'altra ricetta
 * (semilavorato), con quantità e unità. I cicli si impediscono nell'api (`trovaCiclo`).
 */
export const ricettaIngrediente = pgTable(
  'ricetta_ingrediente',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    posizione: integer('posizione').notNull(),
    materiaPrimaId: uuid('materia_prima_id'),
    sottoRicettaId: uuid('sotto_ricetta_id'),
    quantita: numeric('quantita', { precision: 12, scale: 3, mode: 'number' }).notNull(),
    unita: text('unita').notNull(),
  },
  (t) => [
    unique('ricetta_ingrediente_posizione_key').on(t.ricettaId, t.posizione),
    foreignKey({
      name: 'ricetta_ingrediente_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    foreignKey({
      name: 'ricetta_ingrediente_materia_prima_fk',
      columns: [t.tenantId, t.materiaPrimaId],
      foreignColumns: [materiaPrima.tenantId, materiaPrima.id],
    }),
    foreignKey({
      name: 'ricetta_ingrediente_sotto_ricetta_fk',
      columns: [t.tenantId, t.sottoRicettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    index('ricetta_ingrediente_ricetta_idx').on(t.tenantId, t.ricettaId),
    index('ricetta_ingrediente_sotto_idx').on(t.tenantId, t.sottoRicettaId),
    check(
      'ricetta_ingrediente_uno',
      sql`(${t.materiaPrimaId} IS NULL) <> (${t.sottoRicettaId} IS NULL)`,
    ),
    check(
      'ricetta_ingrediente_non_se_stessa',
      sql`${t.sottoRicettaId} IS NULL OR ${t.sottoRicettaId} <> ${t.ricettaId}`,
    ),
    check('ricetta_ingrediente_quantita', sql`${t.quantita} > 0`),
    check('ricetta_ingrediente_unita', sql`${t.unita} IN ('g', 'kg', 'ml', 'l', 'pz')`),
    check('ricetta_ingrediente_posizione', sql`${t.posizione} >= 0`),
  ],
);

/** F-301: codici dell'All. II Reg. 1169/2011 (stessi di `CODICI_ALLERGENI` in @haccp/shared). */
const CODICI_ALLERGENI_SQL = sql.raw(
  `ARRAY['glutine','crostacei','uova','pesce','arachidi','soia','latte','frutta_guscio','sedano','senape','sesamo','solfiti','lupini','molluschi']::text[]`,
);

/**
 * F-301: scheda della materia prima (una per materia prima di F-139): nutrienti per 100 g/ml,
 * allergeni e tracce (codici dell'All. II Reg. 1169/2011; `null` = non indicato), costo
 * d'acquisto, peso unitario e densità. Nessun valore precaricato.
 */
export const materiaPrimaScheda = pgTable(
  'materia_prima_scheda',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    materiaPrimaId: uuid('materia_prima_id').notNull(),
    /** Codice del nutriente → valore (per 100 g o 100 ml secondo `riferimento_nutrienti`). */
    nutrienti: jsonb('nutrienti').notNull().default({}),
    riferimentoNutrienti: text('riferimento_nutrienti').notNull().default('100g'),
    baseNutrienti: text('base_nutrienti'),
    fonteNutrienti: text('fonte_nutrienti'),
    allergeni: text('allergeni').array(),
    tracce: text('tracce').array(),
    fonteAllergeni: text('fonte_allergeni'),
    costoAcquisto: numeric('costo_acquisto', { precision: 12, scale: 4, mode: 'number' }),
    costoUnita: text('costo_unita'),
    costoAggiornatoIl: date('costo_aggiornato_il', { mode: 'string' }),
    pesoUnitarioG: numeric('peso_unitario_g', { precision: 12, scale: 3, mode: 'number' }),
    densitaGMl: numeric('densita_g_ml', { precision: 8, scale: 4, mode: 'number' }),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('materia_prima_scheda_materia_key').on(t.tenantId, t.materiaPrimaId),
    foreignKey({
      name: 'materia_prima_scheda_materia_fk',
      columns: [t.tenantId, t.materiaPrimaId],
      foreignColumns: [materiaPrima.tenantId, materiaPrima.id],
    }),
    check('materia_prima_scheda_riferimento', sql`${t.riferimentoNutrienti} IN ('100g', '100ml')`),
    check(
      'materia_prima_scheda_base',
      sql`${t.baseNutrienti} IS NULL OR ${t.baseNutrienti} IN ('analisi', 'calcolo_ingredienti', 'dati_generali')`,
    ),
    check(
      'materia_prima_scheda_costo_unita',
      sql`${t.costoUnita} IS NULL OR ${t.costoUnita} IN ('kg', 'l', 'pz')`,
    ),
    check(
      'materia_prima_scheda_allergeni',
      sql`(${t.allergeni} IS NULL OR ${t.allergeni} <@ ${CODICI_ALLERGENI_SQL}) AND (${t.tracce} IS NULL OR ${t.tracce} <@ ${CODICI_ALLERGENI_SQL})`,
    ),
    check(
      'materia_prima_scheda_valori',
      sql`(${t.costoAcquisto} IS NULL OR ${t.costoAcquisto} >= 0) AND (${t.pesoUnitarioG} IS NULL OR ${t.pesoUnitarioG} > 0) AND (${t.densitaGMl} IS NULL OR ${t.densitaGMl} > 0)`,
    ),
  ],
);

/**
 * F-304: dati di etichetta di una ricetta di tipo prodotto (Reg. UE 1169/2011 art. 9). Tutti
 * facoltativi e vuoti finché l'operatore non li compila: nessuna durata o dicitura predefinita.
 * Fonte: docs/ricerche/F-304-etichetta-ue.md
 */
export const etichettaProdotto = pgTable(
  'etichetta_prodotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    denominazione: text('denominazione'),
    quantitaNetta: numeric('quantita_netta', { precision: 12, scale: 3, mode: 'number' }),
    unitaQuantita: text('unita_quantita'),
    /** `scadenza` | `tmc` (giorno) | `tmc_mese` (fine mese), All. X. */
    tipoData: text('tipo_data'),
    giorniDurata: integer('giorni_durata'),
    conservazione: text('conservazione'),
    istruzioniUso: text('istruzioni_uso'),
    operatore: text('operatore'),
    origine: text('origine'),
    /** Materie prime o semilavorati (righe dirette) con indicazione quantitativa (art. 22). */
    quid: uuid('quid')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    mostraNutrizione: boolean('mostra_nutrizione').notNull().default(true),
    mostraTracce: boolean('mostra_tracce').notNull().default(false),
    /** F-306: GTIN assegnato dall'operatore (8, 12, 13 o 14 cifre; cifra di controllo nell'api). */
    gtin: text('gtin'),
    /**
     * F-335: sede dello stabilimento di produzione o confezionamento (D.Lgs. 145/2017 art. 3–4).
     * `stabilimento_omesso`: l'azienda dichiara che non serve (coincide con l'operatore, o la
     * riporta già il marchio commerciale).
     */
    stabilimento: text('stabilimento'),
    stabilimentoOmesso: boolean('stabilimento_omesso').notNull().default(false),
    /** F-335: marchio di identificazione (Reg. CE 853/2004 All. II sez. I): paese e numero. */
    marchioPaese: text('marchio_paese'),
    marchioNumero: text('marchio_numero'),
    /** F-335: valori nutrizionali per 100 g o 100 ml (art. 32); per i ml serve la densità. */
    nutrizionePer: text('nutrizione_per').notNull().default('100g'),
    densitaGMl: numeric('densita_g_ml', { precision: 8, scale: 4, mode: 'number' }),
    /** F-337, Regno Unito: nome e indirizzo dell'importatore. */
    importatoreUk: text('importatore_uk'),
    /** F-337, Svizzera: paese di produzione (codice a due lettere) e origine degli ingredienti. */
    paeseProduzione: text('paese_produzione'),
    origineIngredienti: text('origine_ingredienti'),
    /** F-337, Svizzera: allergeni oltre soglia per contaminazione; `null` = non ancora valutate. */
    contaminazioni: text('contaminazioni').array(),
    /**
     * F-309: token opaco della pagina pubblica (e-label); `null` = pagina disattivata. La
     * funzione SECURITY DEFINER `etichetta_per_token` lo risolve senza contesto aziendale.
     */
    tokenPubblico: text('token_pubblico').unique('etichetta_prodotto_token_pubblico_key'),
    pubblicataIl: timestamp('pubblicata_il', { withTimezone: true }),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('etichetta_prodotto_ricetta_key').on(t.tenantId, t.ricettaId),
    foreignKey({
      name: 'etichetta_prodotto_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    check(
      'etichetta_prodotto_unita',
      sql`${t.unitaQuantita} IS NULL OR ${t.unitaQuantita} IN ('g', 'ml')`,
    ),
    check(
      'etichetta_prodotto_tipo_data',
      sql`${t.tipoData} IS NULL OR ${t.tipoData} IN ('scadenza', 'tmc', 'tmc_mese')`,
    ),
    check(
      'etichetta_prodotto_gtin',
      sql`${t.gtin} IS NULL OR ${t.gtin} ~ '^([0-9]{8}|[0-9]{12,14})$'`,
    ),
    check(
      'etichetta_prodotto_marchio',
      sql`(${t.marchioPaese} IS NULL) = (${t.marchioNumero} IS NULL) AND (${t.marchioPaese} IS NULL OR ${t.marchioPaese} ~ '^[A-Z]{2}$')`,
    ),
    check(
      'etichetta_prodotto_paese_produzione',
      sql`${t.paeseProduzione} IS NULL OR ${t.paeseProduzione} ~ '^[A-Z]{2}$'`,
    ),
    check(
      'etichetta_prodotto_nutrizione_per',
      sql`${t.nutrizionePer} IN ('100g', '100ml') AND (${t.densitaGMl} IS NULL OR ${t.densitaGMl} > 0)`,
    ),
    check(
      'etichetta_prodotto_valori',
      sql`(${t.quantitaNetta} IS NULL OR ${t.quantitaNetta} > 0) AND (${t.giorniDurata} IS NULL OR (${t.giorniDurata} >= 0 AND ${t.giorniDurata} <= 3650))`,
    ),
  ],
);

/**
 * F-320: menu, carta, banco o vetrina per il cartello e la scheda allergeni (D.Lgs. 231/2017
 * art. 19). Gli allergeni vengono dalle ricette; qui solo l'elenco dei piatti e la versione
 * dell'ultima stampa (impronta SHA-256 del contenuto). Mai cancellato: si disattiva.
 * Fonte: docs/ricerche/F-320-allergeni-comunicazione.md
 */
export const menuAllergeni = pgTable(
  'menu_allergeni',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    note: text('note'),
    attivo: boolean('attivo').notNull().default(true),
    /** Numero dell'ultima versione stampata (0 = mai stampato). */
    versione: integer('versione').notNull().default(0),
    improntaStampata: text('impronta_stampata'),
    stampatoIl: timestamp('stampato_il', { withTimezone: true }),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('menu_allergeni_tenant_id_id_key').on(t.tenantId, t.id),
    unique('menu_allergeni_nome_key').on(t.tenantId, t.nome),
    check('menu_allergeni_versione', sql`${t.versione} >= 0`),
  ],
);

/** F-320: piatti di un menu, in ordine, con la nota di sostituzione dell'operatore. */
export const menuAllergeniVoce = pgTable(
  'menu_allergeni_voce',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    menuId: uuid('menu_id').notNull(),
    ricettaId: uuid('ricetta_id').notNull(),
    posizione: integer('posizione').notNull(),
    sostituzioni: text('sostituzioni'),
  },
  (t) => [
    unique('menu_allergeni_voce_posizione_key').on(t.menuId, t.posizione),
    unique('menu_allergeni_voce_ricetta_key').on(t.menuId, t.ricettaId),
    foreignKey({
      name: 'menu_allergeni_voce_menu_fk',
      columns: [t.tenantId, t.menuId],
      foreignColumns: [menuAllergeni.tenantId, menuAllergeni.id],
    }),
    foreignKey({
      name: 'menu_allergeni_voce_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    index('menu_allergeni_voce_menu_idx').on(t.tenantId, t.menuId),
  ],
);

/**
 * F-321: matrice della contaminazione crociata della sede (Reg. CE 852/2004 All. II cap. II
 * punto 1, cap. IX punti 3 e 9). Coppie sorgente → destinazione con misure e responsabile scritti
 * dall'azienda: nessuna riga o frequenza precaricata. Mai cancellata: si disattiva.
 * Fonte: docs/ricerche/F-321-contaminazione-crociata.md
 */
export const contaminazioneCrociata = pgTable(
  'contaminazione_crociata',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    sorgente: text('sorgente').notNull(),
    destinazione: text('destinazione').notNull(),
    /** `crudo_cotto` | `allergene` | `utensile` | `altro`. */
    tipo: text('tipo').notNull(),
    /** Codici dell'All. II Reg. UE 1169/2011 (solo per il tipo `allergene`). */
    allergeni: text('allergeni')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Categoria del pericolo come in F-062. */
    categoriaPericolo: text('categoria_pericolo').notNull(),
    misure: text('misure')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    descrizioneMisure: text('descrizione_misure'),
    responsabile: text('responsabile'),
    vocePuliziaId: uuid('voce_pulizia_id'),
    /** F-323: prodotto di pulizia (F-225) usato per questa coppia, con il suo dosaggio. */
    prodottoPuliziaId: uuid('prodotto_pulizia_id'),
    attiva: boolean('attiva').notNull().default(true),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    foreignKey({
      name: 'contaminazione_crociata_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'contaminazione_crociata_voce_pulizia_fk',
      columns: [t.tenantId, t.vocePuliziaId],
      foreignColumns: [vocePianoPulizie.tenantId, vocePianoPulizie.id],
    }),
    foreignKey({
      name: 'contaminazione_crociata_prodotto_pulizia_fk',
      columns: [t.tenantId, t.prodottoPuliziaId],
      foreignColumns: [prodottoPulizia.tenantId, prodottoPulizia.id],
    }),
    index('contaminazione_crociata_sede_idx').on(t.tenantId, t.sedeId),
    check(
      'contaminazione_crociata_tipo',
      sql`${t.tipo} IN ('crudo_cotto', 'allergene', 'utensile', 'altro')`,
    ),
    check(
      'contaminazione_crociata_categoria',
      sql`${t.categoriaPericolo} IN ('biologico', 'chimico', 'fisico', 'allergene', 'altro')`,
    ),
    check(
      'contaminazione_crociata_misure',
      sql`${t.misure} <@ ARRAY['separazione_spaziale', 'separazione_temporale', 'utensili_dedicati', 'contenitori_dedicati', 'pulizia', 'altro']::text[]`,
    ),
  ],
);

/**
 * F-322: scheda del prodotto finito per il piano e il manuale (Comunicazione 2022/C 355/01,
 * All. II punti 4.2–4.3). Testi liberi dell'operatore, vuoti finché non li compila; composizione
 * e allergeni dalle ricette, durata e conservazione dall'etichetta (F-304). Mai cancellata.
 * Fonte: docs/ricerche/F-322-scheda-prodotto.md
 */
export const schedaProdotto = pgTable(
  'scheda_prodotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    origineMaterie: text('origine_materie'),
    caratteristiche: text('caratteristiche'),
    trasformazione: text('trasformazione'),
    confezionamento: text('confezionamento'),
    distribuzione: text('distribuzione'),
    criteri: text('criteri'),
    usoPrevisto: text('uso_previsto'),
    consumatori: text('consumatori'),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('scheda_prodotto_ricetta_key').on(t.tenantId, t.ricettaId),
    foreignKey({
      name: 'scheda_prodotto_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
  ],
);

/**
 * F-103: durata interna e conservazione per l'etichetta interna delle preparazioni di una
 * ricetta (le stabilisce l'operatore: docs/ricerche/F-103-etichette-interne.md). Entrambe
 * facoltative, nessun valore precaricato.
 */
export const durataInterna = pgTable(
  'durata_interna',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    giorni: integer('giorni'),
    conservazione: text('conservazione'),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('durata_interna_ricetta_key').on(t.tenantId, t.ricettaId),
    foreignKey({
      name: 'durata_interna_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    check('durata_interna_giorni', sql`${t.giorni} IS NULL OR ${t.giorni} BETWEEN 0 AND 3650`),
  ],
);

/**
 * F-145: formati di stampa delle etichette dell'azienda: foglio (A4 o altro) a più etichette o
 * rotolo (una etichetta per pagina, per le stampanti di etichette). Misure in millimetri decise
 * dall'azienda, nessun valore normativo. Mai cancellati: si disattivano.
 */
export const formatoStampaEtichetta = pgTable(
  'formato_stampa_etichetta',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    /** `foglio` (più etichette per pagina) o `rotolo` (pagina = etichetta). */
    tipo: text('tipo').notNull(),
    paginaLarghezzaMm: numeric('pagina_larghezza_mm', {
      precision: 6,
      scale: 1,
      mode: 'number',
    }).notNull(),
    paginaAltezzaMm: numeric('pagina_altezza_mm', {
      precision: 6,
      scale: 1,
      mode: 'number',
    }).notNull(),
    etichettaLarghezzaMm: numeric('etichetta_larghezza_mm', {
      precision: 6,
      scale: 1,
      mode: 'number',
    }).notNull(),
    etichettaAltezzaMm: numeric('etichetta_altezza_mm', {
      precision: 6,
      scale: 1,
      mode: 'number',
    }).notNull(),
    colonne: integer('colonne').notNull(),
    righe: integer('righe').notNull(),
    margineAltoMm: numeric('margine_alto_mm', { precision: 6, scale: 1, mode: 'number' }).notNull(),
    margineSinistroMm: numeric('margine_sinistro_mm', {
      precision: 6,
      scale: 1,
      mode: 'number',
    }).notNull(),
    spazioColonneMm: numeric('spazio_colonne_mm', {
      precision: 6,
      scale: 1,
      mode: 'number',
    }).notNull(),
    spazioRigheMm: numeric('spazio_righe_mm', { precision: 6, scale: 1, mode: 'number' }).notNull(),
    attivo: boolean('attivo').notNull().default(true),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('formato_stampa_etichetta_tenant_id_id_key').on(t.tenantId, t.id),
    unique('formato_stampa_etichetta_nome_key').on(t.tenantId, t.nome),
    check('formato_stampa_etichetta_tipo', sql`${t.tipo} IN ('foglio', 'rotolo')`),
    check(
      'formato_stampa_etichetta_griglia',
      sql`${t.colonne} BETWEEN 1 AND 20 AND ${t.righe} BETWEEN 1 AND 40`,
    ),
    check(
      'formato_stampa_etichetta_misure',
      sql`${t.paginaLarghezzaMm} > 0 AND ${t.paginaAltezzaMm} > 0 AND ${t.etichettaLarghezzaMm} > 0 AND ${t.etichettaAltezzaMm} > 0 AND ${t.margineAltoMm} >= 0 AND ${t.margineSinistroMm} >= 0 AND ${t.spazioColonneMm} >= 0 AND ${t.spazioRigheMm} >= 0`,
    ),
  ],
);

/** F-103: registro delle etichette interne stampate per una preparazione della sede. */
export const etichettaInterna = pgTable(
  'etichetta_interna',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    preparazioneId: uuid('preparazione_id').notNull(),
    copie: integer('copie').notNull(),
    /** Data di massimo consumo stampata; null = spazio da compilare a mano. */
    scadenza: date('scadenza'),
    conservazione: text('conservazione'),
    /** F-144: registrazione di abbattimento o bonifica (F-147) riportata sull'etichetta. */
    registrazioneId: uuid('registrazione_id'),
    /** F-145: formato di stampa usato (null = foglio A4 a due colonne predefinito). */
    formatoId: uuid('formato_id'),
    /** F-145: stampa originale di cui questa è una ristampa (null = prima stampa). */
    ristampaDi: uuid('ristampa_di'),
    stampataDa: uuid('stampata_da')
      .notNull()
      .references(() => utente.id),
    stampataIl: timestamp('stampata_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'etichetta_interna_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'etichetta_interna_preparazione_fk',
      columns: [t.tenantId, t.preparazioneId],
      foreignColumns: [preparazione.tenantId, preparazione.id],
    }),
    foreignKey({
      name: 'etichetta_interna_registrazione_fk',
      columns: [t.tenantId, t.registrazioneId],
      foreignColumns: [registrazione.tenantId, registrazione.id],
    }),
    unique('etichetta_interna_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'etichetta_interna_formato_fk',
      columns: [t.tenantId, t.formatoId],
      foreignColumns: [formatoStampaEtichetta.tenantId, formatoStampaEtichetta.id],
    }),
    foreignKey({
      name: 'etichetta_interna_ristampa_fk',
      columns: [t.tenantId, t.ristampaDi],
      foreignColumns: [t.tenantId, t.id],
    }),
    index('etichetta_interna_sede_idx').on(t.tenantId, t.sedeId, t.stampataIl),
    index('etichetta_interna_preparazione_idx').on(t.tenantId, t.preparazioneId),
    check('etichetta_interna_copie', sql`${t.copie} BETWEEN 1 AND 100`),
  ],
);

/**
 * F-144: campi facoltativi stampati sulle etichette interne dell'azienda (nome, lotto, data di
 * preparazione e scadenza ci sono sempre). Senza riga: tutti.
 */
export const impostazioniEtichettaInterna = pgTable(
  'impostazioni_etichetta_interna',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    campi: text('campi').array().notNull(),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [unique('impostazioni_etichetta_interna_tenant_key').on(t.tenantId)],
);

/**
 * F-308: impaginazione delle etichette UE di prodotto dell'azienda: ordine dei blocchi e corpo
 * del carattere (100–200% del formato). Senza riga: impaginazione standard.
 */
export const layoutEtichetta = pgTable(
  'layout_etichetta',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ordine: text('ordine').array().notNull(),
    scala: integer('scala').notNull(),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('layout_etichetta_tenant_key').on(t.tenantId),
    check('layout_etichetta_scala', sql`${t.scala} BETWEEN 100 AND 200`),
  ],
);

/**
 * F-311: traduzioni dei testi di etichetta per lingua, di una ricetta (denominazione,
 * conservazione, istruzioni per l'uso) o di una materia prima (nome nell'elenco ingredienti).
 * L'italiano è il testo base delle schede; upsert, mai cancellata (storia nell'audit log).
 */
export const traduzioneEtichetta = pgTable(
  'traduzione_etichetta',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    lingua: text('lingua').notNull(),
    ricettaId: uuid('ricetta_id'),
    materiaPrimaId: uuid('materia_prima_id'),
    nome: text('nome'),
    conservazione: text('conservazione'),
    istruzioniUso: text('istruzioni_uso'),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('traduzione_etichetta_ricetta_key').on(t.tenantId, t.lingua, t.ricettaId),
    unique('traduzione_etichetta_materia_key').on(t.tenantId, t.lingua, t.materiaPrimaId),
    foreignKey({
      name: 'traduzione_etichetta_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    foreignKey({
      name: 'traduzione_etichetta_materia_fk',
      columns: [t.tenantId, t.materiaPrimaId],
      foreignColumns: [materiaPrima.tenantId, materiaPrima.id],
    }),
    check(
      'traduzione_etichetta_un_riferimento',
      sql`num_nonnulls(${t.ricettaId}, ${t.materiaPrimaId}) = 1`,
    ),
    check('traduzione_etichetta_lingua', sql`${t.lingua} IN ('en', 'de', 'fr', 'es')`),
  ],
);

/**
 * F-307: registro delle stampe delle etichette di prodotto (F-304) su fogli o rotoli (F-145).
 * Ogni stampa e ristampa è una riga (mai modificata né cancellata) con i parametri usati e il
 * PDF generato dal worker (`export_job`).
 */
export const stampaEtichettaProdotto = pgTable(
  'stampa_etichetta_prodotto',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    ricettaId: uuid('ricetta_id').notNull(),
    /** Formato di stampa (F-145); le misure usate sono anche in `parametri`. */
    formatoId: uuid('formato_id').notNull(),
    /** PDF generato dal worker (le esportazioni non si cancellano: il file scade). */
    exportId: uuid('export_id'),
    copie: integer('copie').notNull(),
    /** Posti già usati sul primo foglio. */
    salta: integer('salta').notNull().default(0),
    lotto: text('lotto'),
    /** Parametri dell'etichetta (formato F-305, lingua, codice, peso, prezzo, data) e misure. */
    parametri: jsonb('parametri').notNull().default({}),
    /** Prima stampa di cui questa è una ristampa (null = prima stampa). */
    ristampaDi: uuid('ristampa_di'),
    stampataDa: uuid('stampata_da')
      .notNull()
      .references(() => utente.id),
    stampataIl: timestamp('stampata_il', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('stampa_etichetta_prodotto_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'stampa_etichetta_prodotto_ricetta_fk',
      columns: [t.tenantId, t.ricettaId],
      foreignColumns: [ricetta.tenantId, ricetta.id],
    }),
    foreignKey({
      name: 'stampa_etichetta_prodotto_formato_fk',
      columns: [t.tenantId, t.formatoId],
      foreignColumns: [formatoStampaEtichetta.tenantId, formatoStampaEtichetta.id],
    }),
    foreignKey({
      name: 'stampa_etichetta_prodotto_export_fk',
      columns: [t.tenantId, t.exportId],
      foreignColumns: [exportJob.tenantId, exportJob.id],
    }),
    foreignKey({
      name: 'stampa_etichetta_prodotto_ristampa_fk',
      columns: [t.tenantId, t.ristampaDi],
      foreignColumns: [t.tenantId, t.id],
    }),
    index('stampa_etichetta_prodotto_ricetta_idx').on(t.tenantId, t.ricettaId, t.stampataIl),
    check('stampa_etichetta_prodotto_copie', sql`${t.copie} BETWEEN 1 AND 500`),
    check('stampa_etichetta_prodotto_salta', sql`${t.salta} BETWEEN 0 AND 799`),
  ],
);

/**
 * F-146: alimenti etichettati in giacenza nella sede, uno per preparazione: nasce (o si riapre)
 * alla stampa dell'etichetta interna con la scadenza stampata, si chiude con «consumata» o
 * «eliminata». `avvisata_*` = scadenza per cui l'avviso è già partito (una nuova data li
 * riapre). Mai cancellata.
 */
export const giacenzaEtichettata = pgTable(
  'giacenza_etichettata',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    preparazioneId: uuid('preparazione_id').notNull(),
    /** Scadenza dell'ultima etichetta stampata; null = scritta a mano, nessun avviso. */
    scadenza: date('scadenza'),
    conservazione: text('conservazione'),
    /** `in_giacenza`, `consumata` o `eliminata`. */
    stato: text('stato').notNull().default('in_giacenza'),
    nota: text('nota'),
    chiusaDa: uuid('chiusa_da').references(() => utente.id),
    chiusaIl: timestamp('chiusa_il', { withTimezone: true }),
    avvisataInScadenza: date('avvisata_in_scadenza'),
    avvisataScaduta: date('avvisata_scaduta'),
    creataIl: creatoIl(),
    aggiornataIl: aggiornatoIl(),
  },
  (t) => [
    unique('giacenza_etichettata_tenant_id_id_key').on(t.tenantId, t.id),
    unique('giacenza_etichettata_preparazione_key').on(t.tenantId, t.preparazioneId),
    foreignKey({
      name: 'giacenza_etichettata_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'giacenza_etichettata_preparazione_fk',
      columns: [t.tenantId, t.preparazioneId],
      foreignColumns: [preparazione.tenantId, preparazione.id],
    }),
    index('giacenza_etichettata_sede_idx').on(t.tenantId, t.sedeId, t.stato, t.scadenza),
    check(
      'giacenza_etichettata_stato',
      sql`${t.stato} IN ('in_giacenza', 'consumata', 'eliminata')`,
    ),
    check(
      'giacenza_etichettata_chiusura',
      sql`(${t.stato} = 'in_giacenza') = (${t.chiusaIl} IS NULL)`,
    ),
  ],
);

/**
 * F-146: anticipo dell'avviso «in scadenza» delle giacenze, deciso dall'azienda (nessun
 * default: senza riga o con null si avvisa solo a scadenza superata).
 */
export const impostazioniGiacenze = pgTable(
  'impostazioni_giacenze',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    preavvisoGiorni: integer('preavviso_giorni'),
    aggiornatoDa: uuid('aggiornato_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('impostazioni_giacenze_tenant_key').on(t.tenantId),
    check(
      'impostazioni_giacenze_preavviso',
      sql`${t.preavvisoGiorni} IS NULL OR ${t.preavvisoGiorni} BETWEEN 0 AND 365`,
    ),
  ],
);

/**
 * F-094: iscrizioni Web Push dell'utente, una per browser/dispositivo (globale, come le
 * preferenze: vale per tutte le aziende). `p256dh` e `auth` sono le chiavi del browser per la
 * cifratura del messaggio (RFC 8291). Si cancellano quando l'utente si disiscrive o quando il
 * servizio push risponde che non esiste più (404/410).
 */
export const sottoscrizionePush = pgTable(
  'sottoscrizione_push',
  {
    id: id(),
    utenteId: uuid('utente_id')
      .notNull()
      .references(() => utente.id),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    /** Descrizione breve del dispositivo (dal browser), per riconoscerla nel profilo. */
    dispositivo: text('dispositivo'),
    errori: integer('errori').notNull().default(0),
    ultimoInvioIl: timestamp('ultimo_invio_il', { withTimezone: true }),
    creataIl: creatoIl(),
    aggiornataIl: aggiornatoIl(),
  },
  (t) => [unique('sottoscrizione_push_utente_endpoint_key').on(t.utenteId, t.endpoint)],
);

/**
 * F-224: contenitori dei rifiuti della sede (Reg. CE 852/2004, all. II, cap. VI; ricerca in
 * docs/ricerche/F-224-rifiuti.md). Ogni contenitore ha il suo punto di controllo dal template
 * "rifiuti": la frequenza di svuotamento la decide l'azienda sul punto, nessun valore predefinito.
 */
export const contenitoreRifiuti = pgTable(
  'contenitore_rifiuti',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    sedeId: uuid('sede_id').notNull(),
    localeId: uuid('locale_id'),
    nome: text('nome').notNull(),
    /** Testo libero (es. organico, carta, oli esausti). */
    tipoRifiuto: text('tipo_rifiuto'),
    /** Dove si porta il contenitore o il rifiuto (deposito, punto di raccolta). */
    deposito: text('deposito'),
    /** Contenitore chiudibile (all. II, cap. VI, punto 2); `null` = non indicato. */
    chiudibile: boolean('chiudibile'),
    note: text('note'),
    puntoControlloId: uuid('punto_controllo_id').notNull().unique(),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('contenitore_rifiuti_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'contenitore_rifiuti_sede_fk',
      columns: [t.tenantId, t.sedeId],
      foreignColumns: [sede.tenantId, sede.id],
    }),
    foreignKey({
      name: 'contenitore_rifiuti_locale_fk',
      columns: [t.tenantId, t.localeId],
      foreignColumns: [locale.tenantId, locale.id],
    }),
    foreignKey({
      name: 'contenitore_rifiuti_punto_fk',
      columns: [t.tenantId, t.puntoControlloId],
      foreignColumns: [puntoControllo.tenantId, puntoControllo.id],
    }),
    index('contenitore_rifiuti_sede_idx').on(t.tenantId, t.sedeId),
  ],
);
/**
 * F-230 (corsia B): Regione o Provincia autonoma dell'azienda (codice dell'elenco in
 * `packages/shared/src/regioni.ts`). Una riga per azienda.
 */
export const profiloRegionale = pgTable('profilo_regionale', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenant.id),
  regione: text('regione').notNull(),
  aggiornatoIl: aggiornatoIl(),
});

/**
 * F-230 (corsia B): requisiti formativi e adempimenti regionali inseriti dall'azienda o dal
 * consulente (testo, link, allegato, scadenza), mostrati in formazione e nell'avvio. Nessun
 * contenuto precaricato: gli esempi della ricerca si aggiungono a mano. Non si cancellano.
 */
export const adempimentoRegionale = pgTable(
  'adempimento_regionale',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    /** `formazione` | `adempimento`. */
    tipo: text('tipo').notNull(),
    titolo: text('titolo').notNull(),
    descrizione: text('descrizione'),
    link: text('link'),
    /** Riferimento dell'atto (es. numero e data della delibera). */
    fonte: text('fonte'),
    fileId: uuid('file_id'),
    scadeIl: date('scade_il', { mode: 'string' }),
    preavvisoGiorni: integer('preavviso_giorni'),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('adempimento_regionale_tenant_id_id_key').on(t.tenantId, t.id),
    index('adempimento_regionale_tenant_idx').on(t.tenantId, t.tipo),
    check('adempimento_regionale_tipo', sql`${t.tipo} IN ('formazione', 'adempimento')`),
    check(
      'adempimento_regionale_preavviso',
      sql`${t.preavvisoGiorni} IS NULL OR ${t.preavvisoGiorni} BETWEEN 1 AND 365`,
    ),
  ],
);
/**
 * F-220 (corsia B): periodi in cui un addetto non è disponibile alla manipolazione degli alimenti
 * (Reg. CE 852/2004, All. II, cap. VIII, punto 2). Dato relativo alla salute (GDPR art. 4 n. 15):
 * motivo solo da un elenco chiuso e non clinico, niente diagnosi né testo libero; `al` nullo =
 * periodo in corso. Si cancellano a mano alla fine della conservazione decisa dall'azienda.
 */
export const idoneitaManipolazione = pgTable(
  'idoneita_manipolazione',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    addettoId: uuid('addetto_id').notNull(),
    /** `sintomi_segnalati` | `ferita_non_protetta` | `abbigliamento` | `altro`. */
    motivo: text('motivo').notNull(),
    /** Segnalazione fatta dall'addetto stesso (cap. VIII, punto 2). */
    segnalataDaAddetto: boolean('segnalata_da_addetto').notNull().default(false),
    dal: date('dal', { mode: 'string' }).notNull(),
    al: date('al', { mode: 'string' }),
    registratoDa: uuid('registrato_da')
      .notNull()
      .references(() => utente.id),
    chiusoDa: uuid('chiuso_da').references(() => utente.id),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('idoneita_manipolazione_tenant_id_id_key').on(t.tenantId, t.id),
    foreignKey({
      name: 'idoneita_manipolazione_addetto_fk',
      columns: [t.tenantId, t.addettoId],
      foreignColumns: [addetto.tenantId, addetto.id],
    }),
    uniqueIndex('idoneita_manipolazione_aperta_key')
      .on(t.tenantId, t.addettoId)
      .where(sql`${t.al} IS NULL`),
    check(
      'idoneita_manipolazione_motivo',
      sql`${t.motivo} IN ('sintomi_segnalati', 'ferita_non_protetta', 'abbigliamento', 'altro')`,
    ),
    check('idoneita_manipolazione_periodo', sql`${t.al} IS NULL OR ${t.al} >= ${t.dal}`),
  ],
);

/** F-220 (corsia B): conservazione dei periodi di non disponibilità, decisa dall'azienda. */
export const impostazioniIgienePersonale = pgTable(
  'impostazioni_igiene_personale',
  {
    tenantId: uuid('tenant_id')
      .primaryKey()
      .references(() => tenant.id),
    /** Giorni dopo la fine del periodo; nullo = non impostata (nessun valore predefinito). */
    conservazioneGiorni: integer('conservazione_giorni'),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    check(
      'impostazioni_igiene_personale_conservazione',
      sql`${t.conservazioneGiorni} IS NULL OR ${t.conservazioneGiorni} BETWEEN 1 AND 3650`,
    ),
  ],
);

/**
 * F-225: anagrafica aziendale di detergenti e sanificanti. Dosaggio, tempo di contatto e
 * risciacquo li indica l'azienda dalla scheda tecnica del prodotto: nessun valore predefinito.
 * Non si cancellano: si disattivano.
 */
export const prodottoPulizia = pgTable(
  'prodotto_pulizia',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenant.id),
    nome: text('nome').notNull(),
    tipo: text('tipo').notNull(),
    /** Testo libero come in etichetta (es. «20 ml per litro d'acqua»). */
    dosaggio: text('dosaggio'),
    tempoContattoMinuti: integer('tempo_contatto_minuti'),
    /** `null` = non indicato. */
    risciacquo: boolean('risciacquo'),
    /** Scheda tecnica o di sicurezza (file della funzionalità `registri`). */
    schedaFileId: uuid('scheda_file_id'),
    note: text('note'),
    attivo: boolean('attivo').notNull().default(true),
    creatoIl: creatoIl(),
    aggiornatoIl: aggiornatoIl(),
  },
  (t) => [
    unique('prodotto_pulizia_tenant_id_id_key').on(t.tenantId, t.id),
    unique('prodotto_pulizia_nome_key').on(t.tenantId, t.nome),
    foreignKey({
      name: 'prodotto_pulizia_scheda_fk',
      columns: [t.tenantId, t.schedaFileId],
      foreignColumns: [file.tenantId, file.id],
    }),
    check(
      'prodotto_pulizia_tipo',
      sql`${t.tipo} IN ('detergente', 'sanificante', 'detergente_sanificante')`,
    ),
    check(
      'prodotto_pulizia_tempo_contatto',
      sql`${t.tempoContattoMinuti} IS NULL OR ${t.tempoContattoMinuti} BETWEEN 0 AND 1440`,
    ),
  ],
);
// ── fine corsia B ──
