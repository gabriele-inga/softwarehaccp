/** Fornitori (F-038): query dentro `withTenant` (RLS del tenant; anagrafica aziendale). */
import { and, asc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import { fornitore } from './schema.js';

export type RigaFornitore = typeof fornitore.$inferSelect;
export type NuovoFornitoreDb = Omit<
  typeof fornitore.$inferInsert,
  'id' | 'creatoIl' | 'aggiornatoIl'
>;

export function elencoFornitori(
  tx: Tx,
  f: { q?: string | undefined; soloAttivi?: boolean | undefined },
): Promise<RigaFornitore[]> {
  const cond: (SQL | undefined)[] = [
    f.soloAttivi ? eq(fornitore.attivo, true) : undefined,
    f.q
      ? ilike(fornitore.ragioneSociale, `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
      : undefined,
  ];
  return tx
    .select()
    .from(fornitore)
    .where(and(...cond))
    .orderBy(asc(fornitore.ragioneSociale))
    .limit(500);
}

export async function leggiFornitore(tx: Tx, id: string): Promise<RigaFornitore | null> {
  const [r] = await tx.select().from(fornitore).where(eq(fornitore.id, id));
  return r ?? null;
}

export async function creaFornitore(tx: Tx, riga: NuovoFornitoreDb): Promise<RigaFornitore> {
  const [r] = await tx.insert(fornitore).values(riga).returning();
  if (!r) throw new Error('fornitore non creato');
  return r;
}

export async function modificaFornitore(
  tx: Tx,
  id: string,
  campi: Partial<Omit<NuovoFornitoreDb, 'tenantId'>>,
): Promise<RigaFornitore | null> {
  const [r] = await tx
    .update(fornitore)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(fornitore.id, id))
    .returning();
  return r ?? null;
}

/** F-280: tutti i fornitori dell'azienda (anche disattivati, senza tetto) per CSV e import. */
export function tuttiIFornitori(tx: Tx): Promise<RigaFornitore[]> {
  return tx.select().from(fornitore).orderBy(asc(fornitore.ragioneSociale), asc(fornitore.id));
}
