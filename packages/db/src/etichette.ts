/**
 * Dati di etichetta dei prodotti (F-304, corsia B), dentro `withTenant`: dato aziendale, la RLS
 * limita al tenant. Una riga per ricetta (upsert), mai cancellata: la storia sta nell'audit.
 */
import { eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { etichettaProdotto } from './schema.js';

export type RigaEtichettaProdotto = typeof etichettaProdotto.$inferSelect;
export type CampiEtichettaProdotto = Omit<
  typeof etichettaProdotto.$inferInsert,
  'id' | 'tenantId' | 'ricettaId' | 'creatoIl' | 'aggiornatoIl'
>;

export async function leggiEtichettaProdotto(
  tx: Tx,
  ricettaId: string,
): Promise<RigaEtichettaProdotto | null> {
  const [r] = await tx
    .select()
    .from(etichettaProdotto)
    .where(eq(etichettaProdotto.ricettaId, ricettaId));
  return r ?? null;
}

export async function salvaEtichettaProdotto(
  tx: Tx,
  tenantId: string,
  ricettaId: string,
  campi: CampiEtichettaProdotto,
): Promise<RigaEtichettaProdotto> {
  const [r] = await tx
    .insert(etichettaProdotto)
    .values({ tenantId, ricettaId, ...campi })
    .onConflictDoUpdate({
      target: [etichettaProdotto.tenantId, etichettaProdotto.ricettaId],
      set: { ...campi, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('etichetta non salvata');
  return r;
}
