/** F-340: CRM interno. Esportato da `@haccp/db` come `crm` (docs/12-crm.md). */
export * as tabelle from './schema.js';
export {
  CHIAVI_ESTERNE_VERSO_PROGRAMMA_CRM,
  COLONNE_IMPRONTA_CRM,
  FUNZIONI_CRM,
  GRANT_ATTESI_CRM,
  RUOLI_CRM,
  SCHEMI_CRM,
  SEQUENZE_CRM,
  SOLO_AGGIUNTE_CRM,
  type RuoloCrmConAccesso,
} from './permessi.js';
export {
  ATTORI_REGISTRO_CRM,
  ESITI_REGISTRO_CRM,
  scriviRegistroCrm,
  verificaRegistroCrm,
  type AttoreRegistroCrm,
  type EsitoRegistroCrm,
  type EsitoVerificaRegistroCrm,
  type MotivoCatenaRotta,
  type SqlCrm,
  type VoceRegistroCrm,
} from './registro.js';
