/** Modelli di documento dell'azienda (F-164), dentro `withTenant` (RLS tenant). */
import { asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { modelloDocumento } from './schema.js';

export type RigaModelloDocumento = typeof modelloDocumento.$inferSelect;

export function elencoModelliDocumento(tx: Tx, tutti = false): Promise<RigaModelloDocumento[]> {
  return tx
    .select()
    .from(modelloDocumento)
    .where(tutti ? undefined : eq(modelloDocumento.attivo, true))
    .orderBy(asc(modelloDocumento.titolo));
}

export async function leggiModelloDocumento(
  tx: Tx,
  id: string,
): Promise<RigaModelloDocumento | null> {
  const [r] = await tx.select().from(modelloDocumento).where(eq(modelloDocumento.id, id));
  return r ?? null;
}

export async function creaModelloDocumento(
  tx: Tx,
  d: typeof modelloDocumento.$inferInsert,
): Promise<RigaModelloDocumento> {
  const [r] = await tx.insert(modelloDocumento).values(d).returning();
  if (!r) throw new Error('modello non inserito');
  return r;
}

export async function modificaModelloDocumento(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<RigaModelloDocumento, 'titolo' | 'descrizione' | 'categoriaId' | 'sezioni' | 'attivo'>
  >,
): Promise<RigaModelloDocumento | null> {
  const [r] = await tx
    .update(modelloDocumento)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(modelloDocumento.id, id))
    .returning();
  return r ?? null;
}
