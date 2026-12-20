/** F-343: ciò che le rotte del CRM ricevono (configurazione, database, orologio, servizi). */
import type postgres from 'postgres';
import type { Avvisi } from './avvisi.js';
import type { ConfigCrm } from './config.js';
import type { Limitatore } from './limiti.js';
import type { Orologio } from './orologio.js';
import type { Password } from './password.js';

/** Connessione o transazione aperta come `crm_app`. */
export type Sql = postgres.Sql | postgres.TransactionSql;

export interface Dipendenze {
  config: ConfigCrm;
  /** Connessione del servizio: ruolo `crm_app`, mai altri. */
  sql: postgres.Sql;
  orologio: Orologio;
  password: Password;
  avvisi: Avvisi;
  limitatore: Limitatore;
}
