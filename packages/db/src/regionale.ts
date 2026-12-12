/** Profilo e adempimenti regionali (F-230, corsia B): query dentro `withTenant` (RLS tenant). */
import { asc, desc, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { adempimentoRegionale, profiloRegionale } from './schema.js';

export type RigaAdempimentoRegionale = typeof adempimentoRegionale.$inferSelect;
export type DatiAdempimentoRegionaleDb = Omit<
  typeof adempimentoRegionale.$inferInsert,
  'id' | 'tenantId' | 'creatoIl' | 'aggiornatoIl'
>;

export async function leggiRegione(tx: Tx): Promise<string | null> {
  const [r] = await tx.select().from(profiloRegionale).limit(1);
  return r?.regione ?? null;
}

export async function salvaRegione(tx: Tx, tenantId: string, regione: string): Promise<void> {
  await tx
    .insert(profiloRegionale)
    .values({ tenantId, regione })
    .onConflictDoUpdate({
      target: profiloRegionale.tenantId,
      set: { regione, aggiornatoIl: new Date() },
    });
}

export function adempimentiRegionali(
  tx: Tx,
  o: { tutti?: boolean | undefined } = {},
): Promise<RigaAdempimentoRegionale[]> {
  return tx
    .select()
    .from(adempimentoRegionale)
    .where(o.tutti ? undefined : eq(adempimentoRegionale.attivo, true))
    .orderBy(
      asc(adempimentoRegionale.tipo),
      desc(adempimentoRegionale.attivo),
      asc(adempimentoRegionale.titolo),
    );
}

export async function leggiAdempimentoRegionale(
  tx: Tx,
  id: string,
): Promise<RigaAdempimentoRegionale | null> {
  const [r] = await tx.select().from(adempimentoRegionale).where(eq(adempimentoRegionale.id, id));
  return r ?? null;
}

export async function creaAdempimentoRegionale(
  tx: Tx,
  tenantId: string,
  d: DatiAdempimentoRegionaleDb,
): Promise<RigaAdempimentoRegionale> {
  const [r] = await tx
    .insert(adempimentoRegionale)
    .values({ ...d, tenantId })
    .returning();
  if (!r) throw new Error('adempimento regionale non creato');
  return r;
}

export async function modificaAdempimentoRegionale(
  tx: Tx,
  id: string,
  d: Partial<DatiAdempimentoRegionaleDb>,
): Promise<RigaAdempimentoRegionale | null> {
  const [r] = await tx
    .update(adempimentoRegionale)
    .set({ ...d, aggiornatoIl: new Date() })
    .where(eq(adempimentoRegionale.id, id))
    .returning();
  return r ?? null;
}

