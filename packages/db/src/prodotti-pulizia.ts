/** Prodotti di pulizia e sanificazione (F-225, corsia B), dentro `withTenant`. */
import { asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { prodottoPulizia } from './schema.js';

export type RigaProdottoPulizia = typeof prodottoPulizia.$inferSelect;
type Campi = Omit<
  typeof prodottoPulizia.$inferInsert,
  'id' | 'tenantId' | 'creatoIl' | 'aggiornatoIl'
>;

export function prodottiPulizia(tx: Tx): Promise<RigaProdottoPulizia[]> {
  return tx
    .select()
    .from(prodottoPulizia)
    .orderBy(asc(sql`lower(${prodottoPulizia.nome})`), asc(prodottoPulizia.id));
}

export async function leggiProdottoPulizia(
  tx: Tx,
  id: string,
): Promise<RigaProdottoPulizia | null> {
  const [r] = await tx.select().from(prodottoPulizia).where(eq(prodottoPulizia.id, id));
  return r ?? null;
}

/** `null` se il nome è già usato nell'azienda. */
export async function creaProdottoPulizia(
  tx: Tx,
  tenantId: string,
  campi: Campi,
): Promise<RigaProdottoPulizia | null> {
  const [r] = await tx
    .insert(prodottoPulizia)
    .values({ ...campi, tenantId })
    .onConflictDoNothing({ target: [prodottoPulizia.tenantId, prodottoPulizia.nome] })
    .returning();
  return r ?? null;
}

/** Nome già usato da un altro prodotto dell'azienda (uguale, maiuscole comprese: vincolo unico). */
export async function nomeProdottoPuliziaUsato(
  tx: Tx,
  nome: string,
  esclusoId?: string,
): Promise<boolean> {
  const righe = await tx
    .select({ id: prodottoPulizia.id })
    .from(prodottoPulizia)
    .where(eq(prodottoPulizia.nome, nome));
  return righe.some((r) => r.id !== esclusoId);
}

export async function modificaProdottoPulizia(
  tx: Tx,
  id: string,
  campi: Partial<Campi>,
): Promise<RigaProdottoPulizia | null> {
  const [r] = await tx
    .update(prodottoPulizia)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(prodottoPulizia.id, id))
    .returning();
  return r ?? null;
}
