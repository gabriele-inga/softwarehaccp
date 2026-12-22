/** Gesti che cambiano i numeri: un'operazione nuova, un calcolo adesso, un calcolo vecchio. */
import { expect } from '@playwright/test';
import postgres from 'postgres';
import { disattivaOperatore } from '../../../apps/crm/src/server/comandi/operazioni.js';
import { calcolaRiepiloghi } from '../../../apps/crm/src/server/utilizzo/calcolo.js';
import { URL_CRM, urlAdminDb } from '../ambiente.js';

/** Una connessione di amministratore del database di prova, per preparare e per controllare. */
export async function conAdmin<T>(fai: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    return await fai(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Rifà i riepiloghi con lo stesso calcolo del comando `crm:riepiloghi-ricalcola`, con i permessi
 * di `crm_app`. Non il comando: la sua password nasce a ogni avvio e la conosce solo il servizio.
 * Non la rotta: vale una volta ogni 5 minuti in tutto.
 */
export async function ricalcola(): Promise<Date> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    // Il registro del CRM ricava l'attore da `session_user`: `set role` non basterebbe.
    await sql`set session authorization crm_app`;
    const [r] = await sql<{ ruolo: string }[]>`select session_user::text as ruolo`;
    expect(r?.ruolo).toBe('crm_app');
    const esito = await calcolaRiepiloghi(sql, 'comando');
    if (esito.esito !== 'ok') throw new Error(`calcolo dei riepiloghi: ${esito.esito}`);
    return esito.calcolatoIl;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Un'operazione di adesso, fatta da chi ha lavorato per ultimo in quell'azienda: crescono le
 * operazioni e non gli utenti attivi. Progressivo e impronta li mette il database, come sempre.
 */
export const nuovaOperazione = (aziendaId: string): Promise<void> =>
  conAdmin(async (sql) => {
    const r = await sql.begin(async (tx) => {
      // Il database accetta la riga solo per l'azienda dichiarata, come nel programma.
      await tx`select set_config('app.tenant_id', ${aziendaId}, true)`;
      return tx`
      insert into audit_log (tenant_id, utente_id, attore, azione, entita_tipo)
      select tenant_id, utente_id, attore, 'crea', 'registrazione' from audit_log
      where tenant_id = ${aziendaId} and utente_id is not null
      order by il desc limit 1 returning id`;
    });
    expect(r.length, 'operazione scritta').toBe(1);
  });

/** Sposta indietro i calcoli riusciti, come se il servizio non ne facesse più da `ore` ore. */
export const fermaIlCalcoloDa = (ore: number): Promise<void> =>
  conAdmin(async (sql) => {
    await sql`
      update crm.calcolo set iniziato_il = iniziato_il - ${ore}::int * interval '1 hour',
        finito_il = finito_il - ${ore}::int * interval '1 hour'
      where esito = 'ok'`;
  });

/** Come `haccp-crm-comando operatore-disattiva`, con lo stesso codice e i permessi di `crm_ops`. */
export const disattiva = (email: string): Promise<{ sessioniChiuse: number }> =>
  conAdmin(async (sql) => {
    await sql`set session authorization crm_ops`;
    return disattivaOperatore({ sql, origine: URL_CRM, lanciatoDa: 'prove' }, email);
  });
