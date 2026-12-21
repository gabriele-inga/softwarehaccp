/** F-340: CRM interno. Esportato da `@haccp/db` come `crm` (docs/12-crm.md). */
export * as tabelle from './schema.js';
export {
  CHIAVI_ESTERNE_VERSO_PROGRAMMA_CRM,
  COLONNE_IMPRONTA_CRM,
  COLONNE_LETTE_CRM,
  FUNZIONI_AZIONI_CRM,
  FUNZIONI_CRM,
  FUNZIONI_LETTURA_CRM,
  GRANT_ATTESI_CRM,
  PERMESSI_SCRITTORE_CRM,
  POLICY_LETTURA_CRM,
  RUOLI_CRM,
  SCHEMI_CRM,
  SEQUENZE_CRM,
  SEQUENZE_SCRITTORE_CRM,
  SOLO_AGGIUNTE_CRM,
  type RuoloCrmConAccesso,
} from './permessi.js';
export {
  ATTORI_REGISTRO_CRM,
  ESITI_REGISTRO_CRM,
  MOTIVI_CATENA_ROTTA,
  scriviRegistroCrm,
  verificaRegistroCrm,
  type AttoreRegistroCrm,
  type EsitoRegistroCrm,
  type EsitoVerificaRegistroCrm,
  type MotivoCatenaRotta,
  type SqlCrm,
  type VoceRegistroCrm,
} from './registro.js';
export {
  aziendaCrm,
  aziendeCrm,
  operazioniGiornaliereCrm,
  sediCrm,
  utentiAttiviSettimanaliCrm,
  utilizzoAziendeCrm,
  type AziendaCrm,
  type OperazioniGiornoCrm,
  type SedeCrm,
  type UtilizzoAziendaCrm,
} from './lettura.js';
export {
  cambiaEccezioniCrm,
  cambiaPianoCrm,
  cambiaStatoCrm,
  ErroreAzioneCrm,
  passaggiCrm,
  type AzioneCrm,
  type ModificheEccezioniCrm,
  type PassaggioCrm,
  type RifiutoAzioneCrm,
} from './azioni.js';
export { MODULI_CRM, moduloCrm, type ModuloCrm } from './moduli.js';
export { creaConnessioneCrm, verificaRuoloCrm, type OpzioniConnessioneCrm } from './connessione.js';
