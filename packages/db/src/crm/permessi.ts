/**
 * F-340: che cosa ci si aspetta nel catalogo per il CRM interno (docs/12-crm.md §3.1, §3.2, §3.5).
 * Sono gli elenchi di riferimento per le prove di isolamento: un permesso nuovo o più largo deve
 * far fallire una prova finché non è scritto qui, con il motivo nella migrazione.
 */
import { RUOLI_CRM } from '../amministrazione.js';

export { RUOLI_CRM };

export type RuoloCrmConAccesso = typeof RUOLI_CRM.app | typeof RUOLI_CRM.ops;

/** Schemi del CRM e ruoli che vi hanno `USAGE`. `PUBLIC` e `app_user` non compaiono mai. */
export const SCHEMI_CRM: Record<string, readonly string[]> = {
  crm: [RUOLI_CRM.app, RUOLI_CRM.ops, RUOLI_CRM.scrittore],
  crm_lettura: [RUOLI_CRM.app],
  crm_azioni: [RUOLI_CRM.app, RUOLI_CRM.scrittore],
};

/**
 * Permessi sulle tabelle di `crm`. Lettere = permesso sull'intera tabella (S = SELECT,
 * I = INSERT, U = UPDATE, D = DELETE); `I(…)` e `U(…)` = INSERT o UPDATE sulle sole colonne
 * elencate, in ordine alfabetico. Stringa vuota = nessun permesso.
 */
export const GRANT_ATTESI_CRM: Record<string, Record<RuoloCrmConAccesso, string>> = {
  // Lavoro commerciale e riepiloghi: solo il servizio. I comandi sul server non li vedono.
  azienda_etichetta: { crm_app: 'SIUD', crm_ops: '' },
  azienda_scheda: { crm_app: 'SIU', crm_ops: '' },
  calcolo: { crm_app: 'SIU', crm_ops: '' },
  etichetta: { crm_app: 'SIUD', crm_ops: '' },
  // Autore, azienda e data di creazione non si cambiano; la versione la cambia solo il trigger.
  nota: { crm_app: 'SI U(eliminata_il,modificata_da,modificata_il,testo,tipo)', crm_ops: '' },
  promemoria: {
    crm_app:
      'SI U(assegnatario_id,completato_da,completato_il,nota_esito_id,scadenza,stato,titolo)',
    crm_ops: '',
  },
  referente: {
    crm_app: 'SI U(aggiornato_il,eliminato_il,email,nome,principale,ruolo,telefono)',
    crm_ops: '',
  },
  riepilogo_azienda: { crm_app: 'SIU', crm_ops: '' },
  utilizzo_giornaliero: { crm_app: 'SIUD', crm_ops: '' },
  attivazione: {
    crm_app:
      'S U(annullato_il,password_hash_provvisorio,tentativi,totp_segreto_provvisorio,usato_il)',
    crm_ops: 'SIU',
  },
  blocco_accesso: { crm_app: 'SIUD', crm_ops: 'SD' },
  codice_recupero: { crm_app: 'SID U(usato_il)', crm_ops: 'SD' },
  operatore: {
    crm_app:
      'S U(aggiornato_il,password_cambiata_il,password_hash,totp_attivato_il,totp_segreto,totp_ultimo_passo)',
    crm_ops: 'SIU',
  },
  registro: {
    crm_app: 'S I(attore,azienda_id,azione,dettagli,esito,ip,operatore_id,request_id,user_agent)',
    crm_ops: 'S I(attore,azienda_id,azione,dettagli,esito,ip,operatore_id,request_id,user_agent)',
  },
  registro_testa: { crm_app: '', crm_ops: '' },
  sessione: {
    crm_app: 'SI U(chiusa_il,conferme_fallite,motivo_chiusura,ultima_attivita_il)',
    crm_ops: 'S U(chiusa_il,motivo_chiusura)',
  },
  sfida: { crm_app: 'SID U(tentativi)', crm_ops: '' },
};

/**
 * F-342: le sole colonne del programma che `crm_lettore` (proprietario delle funzioni di
 * `crm_lettura`) può leggere. Nessun permesso di tabella intera, nessun altro permesso.
 * `utente_id` serve a contare persone diverse e non esce da nessuna funzione.
 */
export const COLONNE_LETTE_CRM: Record<string, readonly string[]> = {
  audit_accessi: ['azione', 'il', 'utente_id'],
  audit_log: ['attore', 'azione', 'entita_tipo', 'il', 'tenant_id', 'utente_id'],
  file: ['dimensione', 'tenant_id'],
  invito: ['accettato_il', 'tenant_id'],
  membership: ['ruolo', 'stato', 'tenant_id', 'utente_id', 'valido_al', 'valido_dal'],
  sede: ['archiviata_il', 'comune', 'creato_il', 'id', 'nome', 'provincia', 'tenant_id'],
  tenant: [
    'creato_il',
    'feature_flags',
    'id',
    'piano',
    'piva',
    'ragione_sociale',
    'stato',
    'tipologia_attivita',
  ],
  utente: ['giro_iniziale_il', 'id', 'stato'],
};

/** Tabelle del programma con la policy `crm_lettura` (sola lettura, solo `crm_lettore`). */
export const POLICY_LETTURA_CRM = [
  'audit_log',
  'file',
  'invito',
  'membership',
  'sede',
  'tenant',
] as const;

/**
 * Funzioni di `crm_lettura` (proprietario `crm_lettore`, eseguibili solo da `crm_app`) e nomi
 * delle colonne che restituiscono. Nessuna colonna identifica una persona.
 */
export const FUNZIONI_LETTURA_CRM: Record<string, readonly string[]> = {
  'crm_lettura.aziende(uuid)': [
    'azienda_id',
    'ragione_sociale',
    'piva',
    'tipologia_attivita',
    'piano',
    'feature_flags',
    'stato',
    'iscritta_il',
    'sedi_attive',
    'comuni',
  ],
  'crm_lettura.operazioni_giornaliere(date,date,uuid)': [
    'azienda_id',
    'giorno',
    'entita_tipo',
    'azione',
    'operazioni',
  ],
  'crm_lettura.sedi(uuid)': ['nome', 'comune', 'provincia', 'archiviata'],
  'crm_lettura.utenti_attivi_settimanali(uuid,integer)': ['settimana', 'utenti_attivi'],
  'crm_lettura.utilizzo_aziende()': [
    'azienda_id',
    'adesso',
    'ultimo_accesso',
    'ultima_operazione',
    'utenti_attivi_7',
    'utenti_attivi_30',
    'utenti_totali',
    'primo_invito_accettato',
    'giro_finito',
    'prima_registrazione',
    'sedi_attive',
    'prima_sede',
    'spazio_byte',
  ],
};

/**
 * F-352: tutto ciò che `crm_scrittore` (proprietario delle funzioni di `crm_azioni`) può fare, in
 * qualunque schema: `S`, `I`, `U` sulle sole colonne elencate, in ordine alfabetico. Nessun
 * permesso di tabella intera. Le colonne di `membership` servono alla regola `tenant_membro` di
 * `tenant`, che vale per ogni ruolo: nessuna funzione le legge.
 */
export const PERMESSI_SCRITTORE_CRM: Record<string, string> = {
  'crm.operatore': 'S(disattivato_il,id,totp_attivato_il)',
  'crm.registro': 'I(attore,azienda_id,azione,dettagli,ip,operatore_id,request_id,user_agent)',
  'crm.sessione': 'S(chiusa_il,id,operatore_id,scade_il,ultima_attivita_il)',
  'public.audit_log':
    'I(attore,azione,dopo,entita_id,entita_tipo,hash,motivo,prima,progressivo,request_id,tenant_id)',
  'public.membership': 'S(stato,tenant_id,utente_id,valido_al,valido_dal)',
  'public.tenant': 'S(feature_flags,id,piano,stato) U(aggiornato_il,feature_flags,piano,stato)',
};
/** Sequenze che `crm_scrittore` può usare, in qualunque schema. */
export const SEQUENZE_SCRITTORE_CRM = ['crm.registro_id_seq', 'public.audit_log_id_seq'] as const;

/** Funzioni di `crm_azioni` (proprietario `crm_scrittore`, eseguibili solo da `crm_app`). */
export const FUNZIONI_AZIONI_CRM = [
  'crm_azioni.cambia_eccezioni(uuid,jsonb,jsonb,text,text,uuid,uuid,text,text,text)',
  'crm_azioni.cambia_piano(uuid,text,text,text,text,uuid,uuid,text,text,text)',
  'crm_azioni.cambia_stato(uuid,text,text,text,text,uuid,uuid,text,text,text)',
  'crm_azioni.passaggi()',
  'crm_azioni.sessione_valida(uuid,uuid)',
] as const;

/** Sequenze di `crm` e ruoli che vi hanno `USAGE` (nessun altro permesso). */
export const SEQUENZE_CRM: Record<string, readonly string[]> = {
  registro_id_seq: [RUOLI_CRM.app, RUOLI_CRM.ops, RUOLI_CRM.scrittore],
};

/**
 * Funzioni dello schema `crm` (interne: non toccano dati del programma, proprietario
 * `app_owner`) e ruoli che le possono eseguire. Le funzioni dei trigger non le esegue nessuno
 * direttamente.
 */
export const FUNZIONI_CRM: Record<string, readonly string[]> = {
  'crm.nota_eliminata_il()': [],
  'crm.pulizia()': [RUOLI_CRM.app],
  'crm.referente_eliminato_il()': [],
  'crm.registro_catena()': [],
  'crm.registro_hash(crm.registro)': [],
  'crm.registro_immutabile()': [],
  'crm.registro_verifica()': [RUOLI_CRM.app, RUOLI_CRM.ops],
  'crm.versione_avanti()': [],
};

/** Tabelle di `crm` che si possono solo allungare, per chiunque. */
export const SOLO_AGGIUNTE_CRM = ['registro'] as const;

/** Colonne che contengono solo impronte (64 cifre esadecimali), mai il valore. */
export const COLONNE_IMPRONTA_CRM: Record<string, readonly string[]> = {
  attivazione: ['token_hash'],
  blocco_accesso: ['chiave'],
  codice_recupero: ['codice_hash'],
  sessione: ['token_hash', 'user_agent_hash'],
  sfida: ['token_hash'],
};

/**
 * Chiavi esterne che dallo schema `crm` puntano al programma: solo `azienda_id` verso
 * `public.tenant`. Mai verso utenti, appartenenze o sessioni del programma (S-03); il registro
 * non ne ha, così resta anche se un'azienda viene cancellata.
 */
export const CHIAVI_ESTERNE_VERSO_PROGRAMMA_CRM: Record<string, string> = {
  azienda_etichetta: 'azienda_id → public.tenant',
  azienda_scheda: 'azienda_id → public.tenant',
  nota: 'azienda_id → public.tenant',
  promemoria: 'azienda_id → public.tenant',
  referente: 'azienda_id → public.tenant',
  riepilogo_azienda: 'azienda_id → public.tenant',
  utilizzo_giornaliero: 'azienda_id → public.tenant',
};
