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
  crm: [RUOLI_CRM.app, RUOLI_CRM.ops],
  crm_lettura: [RUOLI_CRM.app],
  crm_azioni: [RUOLI_CRM.app],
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
  nota: { crm_app: 'SIU', crm_ops: '' },
  promemoria: { crm_app: 'SIU', crm_ops: '' },
  referente: { crm_app: 'SIU', crm_ops: '' },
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

/** Sequenze di `crm` e ruoli che vi hanno `USAGE` (nessun altro permesso). */
export const SEQUENZE_CRM: Record<string, readonly string[]> = {
  registro_id_seq: [RUOLI_CRM.app, RUOLI_CRM.ops],
};

/**
 * Funzioni dello schema `crm` (interne: non toccano dati del programma, proprietario
 * `app_owner`) e ruoli che le possono eseguire. Le funzioni dei trigger non le esegue nessuno
 * direttamente.
 */
export const FUNZIONI_CRM: Record<string, readonly string[]> = {
  'crm.pulizia()': [RUOLI_CRM.app],
  'crm.registro_catena()': [],
  'crm.registro_hash(crm.registro)': [],
  'crm.registro_immutabile()': [],
  'crm.registro_verifica()': [RUOLI_CRM.app, RUOLI_CRM.ops],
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
