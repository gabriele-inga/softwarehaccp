/** F-174: manuale HACCP della sede, dentro `withTenant` (RLS tenant + sede). */
import { eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { manualeHaccp } from './schema.js';

export type RigaManualeHaccp = typeof manualeHaccp.$inferSelect;

export async function leggiManualeSede(tx: Tx, sedeId: string): Promise<RigaManualeHaccp | null> {
  const [r] = await tx.select().from(manualeHaccp).where(eq(manualeHaccp.sedeId, sedeId));
  return r ?? null;
}

/** Manuali delle sedi visibili (per riconoscerli nell'archivio e nel pacchetto ispezione). */
export function elencoManuali(tx: Tx): Promise<RigaManualeHaccp[]> {
  return tx.select().from(manualeHaccp);
}

/**
 * Collega la sede al documento che fa da manuale (uno per sede: se c'era, si sostituisce il
 * documento, per esempio dopo che il precedente è stato archiviato).
 */
export async function impostaManualeSede(
  tx: Tx,
  riga: Pick<RigaManualeHaccp, 'tenantId' | 'sedeId' | 'documentoId' | 'creatoDa'>,
): Promise<RigaManualeHaccp> {
  const [r] = await tx
    .insert(manualeHaccp)
    .values(riga)
    .onConflictDoUpdate({
      target: [manualeHaccp.tenantId, manualeHaccp.sedeId],
      set: { documentoId: riga.documentoId, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('manuale non salvato');
  return r;
}
