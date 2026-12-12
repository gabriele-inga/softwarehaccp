/**
 * Matrice della contaminazione crociata (F-321, corsia B), dentro `withTenant`: RLS di tenant e
 * di sede. Righe mai cancellate (si disattivano); la storia sta nell'audit log.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { contaminazioneCrociata, prodottoPulizia, vocePianoPulizie } from './schema.js';

export type RigaContaminazione = typeof contaminazioneCrociata.$inferSelect;
export type CampiContaminazione = Omit<
  typeof contaminazioneCrociata.$inferInsert,
  'id' | 'tenantId' | 'sedeId' | 'creatoIl' | 'aggiornatoIl'
>;

/**
 * Righe della sede con la superficie della voce del piano pulizie collegata e (F-323) il
 * prodotto di pulizia collegato.
 */
export function elencoContaminazioni(tx: Tx, sedeId: string) {
  return tx
    .select({
      riga: contaminazioneCrociata,
      superficie: vocePianoPulizie.superficie,
      prodotto: prodottoPulizia,
    })
    .from(contaminazioneCrociata)
    .leftJoin(vocePianoPulizie, eq(vocePianoPulizie.id, contaminazioneCrociata.vocePuliziaId))
    .leftJoin(prodottoPulizia, eq(prodottoPulizia.id, contaminazioneCrociata.prodottoPuliziaId))
    .where(eq(contaminazioneCrociata.sedeId, sedeId))
    .orderBy(
      asc(contaminazioneCrociata.tipo),
      asc(contaminazioneCrociata.sorgente),
      asc(contaminazioneCrociata.creatoIl),
    );
}

export async function leggiContaminazione(
  tx: Tx,
  id: string,
  sedeId: string,
): Promise<RigaContaminazione | null> {
  const [r] = await tx
    .select()
    .from(contaminazioneCrociata)
    .where(and(eq(contaminazioneCrociata.id, id), eq(contaminazioneCrociata.sedeId, sedeId)));
  return r ?? null;
}

export async function creaContaminazione(
  tx: Tx,
  tenantId: string,
  sedeId: string,
  campi: CampiContaminazione,
): Promise<RigaContaminazione> {
  const [r] = await tx
    .insert(contaminazioneCrociata)
    .values({ tenantId, sedeId, ...campi })
    .returning();
  if (!r) throw new Error('riga non creata');
  return r;
}

export async function modificaContaminazione(
  tx: Tx,
  id: string,
  sedeId: string,
  campi: Partial<CampiContaminazione>,
): Promise<RigaContaminazione | null> {
  const [r] = await tx
    .update(contaminazioneCrociata)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(contaminazioneCrociata.id, id), eq(contaminazioneCrociata.sedeId, sedeId)))
    .returning();
  return r ?? null;
}
