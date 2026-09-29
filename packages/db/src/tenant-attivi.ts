import { sql } from 'drizzle-orm';
import type { Db } from './client.js';

/**
 * Id dei tenant non disdetti, per i job di sistema che si ripetono su ogni tenant (F-126).
 * Passa dalla funzione `tenant_da_elaborare()` (SECURITY DEFINER): nessun altro dato del tenant.
 */
export async function tenantDaElaborare(db: Db): Promise<string[]> {
  const righe = await db.execute<{ id: string }>(sql`select id from tenant_da_elaborare() as id`);
  return righe.map((r) => r.id);
}
