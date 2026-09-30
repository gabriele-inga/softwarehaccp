/** Gravità delle NC (F-050): query da usare dentro `withTenant` (RLS tenant). */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { gravitaNc } from './schema.js';

export type RigaGravita = typeof gravitaNc.$inferSelect;

/** Gravità attive in ordine (con `tutte` anche quelle tolte dall'elenco). */
export function elencoGravita(tx: Tx, tutte = false): Promise<RigaGravita[]> {
  return tx
    .select()
    .from(gravitaNc)
    .where(tutte ? undefined : eq(gravitaNc.attiva, true))
    .orderBy(asc(gravitaNc.ordine), asc(gravitaNc.nome));
}

export async function leggiGravita(tx: Tx, id: string): Promise<RigaGravita | null> {
  const [r] = await tx.select().from(gravitaNc).where(eq(gravitaNc.id, id));
  return r ?? null;
}

/**
 * Sostituisce l'elenco: le voci con `id` si aggiornano (anche riattivandole), le nuove si
 * inseriscono, quelle assenti si disattivano (restano per le NC che le usano). L'ordine è
 * quello dell'elenco. `null` se un `id` non esiste nel tenant.
 */
export async function sostituisciGravita(
  tx: Tx,
  tenantId: string,
  voci: readonly { id?: string | undefined; nome: string; colore: string }[],
): Promise<{ prima: RigaGravita[]; dopo: RigaGravita[] } | null> {
  const prima = await elencoGravita(tx, true);
  const esistenti = new Set(prima.map((g) => g.id));
  if (voci.some((v) => v.id !== undefined && !esistenti.has(v.id))) return null;
  const tenute = new Set<string>();
  for (const [ordine, v] of voci.entries()) {
    if (v.id) {
      tenute.add(v.id);
      await tx
        .update(gravitaNc)
        .set({ nome: v.nome, colore: v.colore, ordine, attiva: true, aggiornatoIl: sql`now()` })
        .where(eq(gravitaNc.id, v.id));
    } else {
      await tx.insert(gravitaNc).values({ tenantId, nome: v.nome, colore: v.colore, ordine });
    }
  }
  for (const g of prima.filter((x) => x.attiva && !tenute.has(x.id))) {
    await tx
      .update(gravitaNc)
      .set({ attiva: false, aggiornatoIl: sql`now()` })
      .where(and(eq(gravitaNc.id, g.id), eq(gravitaNc.attiva, true)));
  }
  return { prima: prima.filter((g) => g.attiva), dopo: await elencoGravita(tx) };
}
