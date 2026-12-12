/**
 * Impaginazione delle etichette di prodotto (F-308, corsia B), dentro `withTenant`: una riga
 * per azienda (upsert), mai cancellata: la storia sta nell'audit.
 */
import type { Tx } from './client.js';
import { layoutEtichetta } from './schema.js';

export type RigaLayoutEtichetta = typeof layoutEtichetta.$inferSelect;

export async function leggiLayoutEtichetta(tx: Tx): Promise<RigaLayoutEtichetta | null> {
  const [r] = await tx.select().from(layoutEtichetta);
  return r ?? null;
}

export async function salvaLayoutEtichetta(
  tx: Tx,
  tenantId: string,
  v: { ordine: string[]; scala: number; aggiornatoDa: string },
): Promise<void> {
  await tx
    .insert(layoutEtichetta)
    .values({ tenantId, ...v })
    .onConflictDoUpdate({
      target: layoutEtichetta.tenantId,
      set: { ...v, aggiornatoIl: new Date() },
    });
}
