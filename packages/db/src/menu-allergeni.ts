/**
 * Menu per il cartello e la scheda allergeni (F-320, corsia B), dentro `withTenant`: dato
 * aziendale, la RLS limita al tenant. Il menu non si cancella (si disattiva); le voci si
 * riscrivono in blocco. La storia sta nell'audit log.
 */
import { asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { menuAllergeni, menuAllergeniVoce } from './schema.js';

export type RigaMenuAllergeni = typeof menuAllergeni.$inferSelect;
export interface VoceMenuAllergeni {
  ricettaId: string;
  sostituzioni: string | null;
}

export function elencoMenuAllergeni(tx: Tx): Promise<RigaMenuAllergeni[]> {
  return tx.select().from(menuAllergeni).orderBy(asc(menuAllergeni.nome));
}

export async function leggiMenuAllergeni(tx: Tx, id: string): Promise<RigaMenuAllergeni | null> {
  const [r] = await tx.select().from(menuAllergeni).where(eq(menuAllergeni.id, id));
  return r ?? null;
}

/** Voci di tutti i menu dell'azienda (raggruppate dal chiamante), in ordine di posizione. */
export function vociMenuAllergeni(tx: Tx, menuId?: string) {
  return tx
    .select({
      menuId: menuAllergeniVoce.menuId,
      ricettaId: menuAllergeniVoce.ricettaId,
      sostituzioni: menuAllergeniVoce.sostituzioni,
    })
    .from(menuAllergeniVoce)
    .where(menuId ? eq(menuAllergeniVoce.menuId, menuId) : undefined)
    .orderBy(asc(menuAllergeniVoce.menuId), asc(menuAllergeniVoce.posizione));
}

export async function creaMenuAllergeni(
  tx: Tx,
  d: Pick<RigaMenuAllergeni, 'tenantId' | 'nome' | 'note' | 'aggiornatoDa'>,
): Promise<RigaMenuAllergeni | null> {
  const [r] = await tx.insert(menuAllergeni).values(d).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaMenuAllergeni(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaMenuAllergeni,
      'nome' | 'note' | 'attivo' | 'versione' | 'improntaStampata' | 'stampatoIl' | 'aggiornatoDa'
    >
  >,
): Promise<RigaMenuAllergeni | null> {
  const [r] = await tx
    .update(menuAllergeni)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(menuAllergeni.id, id))
    .returning();
  return r ?? null;
}

/** Sostituisce le voci del menu (nell'ordine dato). */
export async function salvaVociMenuAllergeni(
  tx: Tx,
  tenantId: string,
  menuId: string,
  voci: readonly VoceMenuAllergeni[],
): Promise<void> {
  await tx.delete(menuAllergeniVoce).where(eq(menuAllergeniVoce.menuId, menuId));
  if (voci.length > 0)
    await tx
      .insert(menuAllergeniVoce)
      .values(voci.map((v, posizione) => ({ tenantId, menuId, posizione, ...v })));
}
