/**
 * F-172: link in sola lettura per l'organo di controllo. La ricerca per token avviene senza
 * contesto aziendale tramite la funzione SECURITY DEFINER `accesso_ispettore_per_token` (solo
 * id, azienda e sede di un link valido); tutto il resto dentro `withTenant` (RLS tenant + sede).
 */
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import { accessoIspettore } from './schema.js';

export type RigaAccessoIspettore = typeof accessoIspettore.$inferSelect;

export interface AccessoIspettoreValido {
  id: string;
  tenantId: string;
  sedeId: string;
}

/** Link non revocato e non scaduto con quell'hash (di un'azienda non disdetta), altrimenti null. */
export async function accessoIspettorePerToken(
  db: Db,
  tokenHash: string,
): Promise<AccessoIspettoreValido | null> {
  const [r] = await db.execute<{ id: string; tenant_id: string; sede_id: string }>(
    sql`select * from accesso_ispettore_per_token(${tokenHash})`,
  );
  return r ? { id: r.id, tenantId: r.tenant_id, sedeId: r.sede_id } : null;
}

export async function leggiAccessoIspettore(
  tx: Tx,
  id: string,
): Promise<RigaAccessoIspettore | null> {
  const [r] = await tx.select().from(accessoIspettore).where(eq(accessoIspettore.id, id));
  return r ?? null;
}

/** Link non revocato della sede (anche se scaduto), se c'è. */
export async function accessoIspettoreDellaSede(
  tx: Tx,
  sedeId: string,
): Promise<RigaAccessoIspettore | null> {
  const [r] = await tx
    .select()
    .from(accessoIspettore)
    .where(and(eq(accessoIspettore.sedeId, sedeId), isNull(accessoIspettore.revocatoIl)));
  return r ?? null;
}

/** Revoca i link non revocati della sede; restituisce quelli revocati. */
export async function revocaAccessiIspettore(
  tx: Tx,
  o: { sedeId: string; utenteId: string },
): Promise<RigaAccessoIspettore[]> {
  return tx
    .update(accessoIspettore)
    .set({ revocatoIl: sql`now()`, revocatoDa: o.utenteId })
    .where(and(eq(accessoIspettore.sedeId, o.sedeId), isNull(accessoIspettore.revocatoIl)))
    .returning();
}

export async function creaAccessoIspettore(
  tx: Tx,
  v: Pick<
    typeof accessoIspettore.$inferInsert,
    'tenantId' | 'sedeId' | 'tokenHash' | 'sezioni' | 'dal' | 'al' | 'exportId' | 'creatoDa'
  > & { scadeIl: Date },
): Promise<RigaAccessoIspettore> {
  const [r] = await tx.insert(accessoIspettore).values(v).returning();
  if (!r) throw new Error('link per l’ispezione non creato');
  return r;
}

/**
 * Rende la transazione corrente di sola lettura (difesa in profondità per le letture senza
 * account): qualunque scrittura successiva nella stessa transazione fallisce.
 */
export async function transazioneSolaLettura(tx: Tx): Promise<void> {
  await tx.execute(sql`set transaction read only`);
}
