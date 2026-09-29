import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from './client.js';

/**
 * Utente del contesto dei job di sistema del worker (uuid nullo, non esiste in `utente`).
 * Le voci di audit scritte con questo contesto hanno `attore = 'sistema'` e `utente_id` nullo.
 */
export const UTENTE_SISTEMA = '00000000-0000-0000-0000-000000000000';

/** Contesto RLS di una richiesta (sottoinsieme del `ctx` di docs/04). */
export interface ContestoTenant {
  tenantId: string;
  userId: string;
  /** Sedi consentite; `'*'` = tutte le sedi del tenant. Elenco vuoto ⇒ nessuna sede. */
  sedi: readonly string[] | '*';
}

const schemaContesto = z.object({
  tenantId: z.uuid(),
  userId: z.uuid(),
  sedi: z.union([z.literal('*'), z.array(z.uuid()).readonly()]),
});

/**
 * Esegue `fn` in una transazione con il contesto del tenant impostato via
 * `set_config(..., true)`: il contesto sparisce a fine transazione e non "trapela"
 * su altre richieste che riusano la stessa connessione del pool.
 */
export async function withTenant<T>(
  db: Db,
  ctx: ContestoTenant,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const { tenantId, userId, sedi } = schemaContesto.parse(ctx);
  const valoreSedi = sedi === '*' ? '*' : sedi.join(',');
  return db.transaction(async (tx) => {
    await tx.execute(sql`select
      set_config('app.tenant_id', ${tenantId}, true),
      set_config('app.user_id', ${userId}, true),
      set_config('app.sedi', ${valoreSedi}, true)`);
    return fn(tx);
  });
}

/**
 * Contesto del solo utente (nessun tenant): vede in lettura soltanto le proprie membership.
 * Serve a risolvere `/t/:tenantId` e a elencare le aziende dell'utente.
 */
export async function withUtente<T>(
  db: Db,
  userId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const id = z.uuid().parse(userId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${id}, true)`);
    return fn(tx);
  });
}
