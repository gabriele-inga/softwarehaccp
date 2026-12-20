/**
 * F-340: aiuti per le prove del CRM interno. Solo per i test: usa il superutente del cluster
 * di prova, che in produzione il CRM non ha mai.
 */
import postgres from 'postgres';

/**
 * Apre una connessione che il database vede come aperta dal ruolo indicato: `session_user` e
 * `current_user` sono quel ruolo e valgono i suoi permessi. Non serve dare accesso o credenziali
 * ai ruoli del CRM (che nel cluster di prova, condiviso tra più pacchetti, restano senza accesso).
 * Una sola connessione: l'identità vale per tutte le query.
 */
export async function connessioneCome(urlAdminDb: string, ruolo: string): Promise<postgres.Sql> {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(ruolo)) throw new Error(`Ruolo non valido: ${ruolo}`);
  const sql = postgres(urlAdminDb, {
    max: 1,
    idle_timeout: 0,
    max_lifetime: 0,
    onnotice: () => undefined,
  });
  await sql.unsafe(`SET SESSION AUTHORIZATION ${ruolo}`);
  return sql;
}
