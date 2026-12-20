/**
 * F-343: connessione del CRM interno al database. Il servizio entra come `crm_app`
 * (`CRM_DATABASE_URL`), i comandi sul server come `crm_ops` (`CRM_OPS_DATABASE_URL`): mai con
 * l'indirizzo dell'app o con quello di amministrazione (docs/12-crm.md §3.1, S-39).
 */
import postgres from 'postgres';
import { RUOLI_CRM } from '../amministrazione.js';
import type { RuoloCrmConAccesso } from './permessi.js';

export interface OpzioniConnessioneCrm {
  /** Connessioni al massimo (il ruolo `crm_app` ne ammette 10, `crm_ops` 2). */
  max?: number;
}

/** Apre il gruppo di connessioni. Non controlla il ruolo: lo fa `verificaRuoloCrm`. */
export function creaConnessioneCrm(url: string, o: OpzioniConnessioneCrm = {}): postgres.Sql {
  return postgres(url, {
    max: o.max ?? 5,
    idle_timeout: 30,
    onnotice: () => undefined,
  });
}

/**
 * Controlla con chi è aperta la connessione: deve essere il ruolo atteso, senza privilegi di
 * superutente e senza `BYPASSRLS`. Se non è così lancia un errore che non contiene l'indirizzo
 * del database.
 */
export async function verificaRuoloCrm(
  sql: postgres.Sql,
  atteso: RuoloCrmConAccesso,
): Promise<void> {
  if (atteso !== RUOLI_CRM.app && atteso !== RUOLI_CRM.ops) {
    throw new Error('Ruolo del CRM non previsto');
  }
  const [r] = await sql<{ ruolo: string; superutente: boolean; scavalca: boolean }[]>`
    select session_user::text as ruolo, r.rolsuper as superutente, r.rolbypassrls as scavalca
    from pg_catalog.pg_roles r where r.rolname = session_user`;
  if (!r || r.ruolo !== atteso) {
    throw new Error(`La connessione del CRM deve usare il ruolo ${atteso}`);
  }
  if (r.superutente || r.scavalca) {
    throw new Error(`Il ruolo ${atteso} non deve essere superutente né avere BYPASSRLS`);
  }
}
