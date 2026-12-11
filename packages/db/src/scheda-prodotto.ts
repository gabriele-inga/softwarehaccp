/**
 * Schede del prodotto finito (F-322, corsia B), dentro `withTenant`: dato aziendale, la RLS
 * limita al tenant. Una riga per ricetta (upsert), mai cancellata: la storia sta nell'audit.
 */
import { eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { schedaProdotto } from './schema.js';

export type RigaSchedaProdotto = typeof schedaProdotto.$inferSelect;
export type CampiRigaSchedaProdotto = Pick<
  RigaSchedaProdotto,
  | 'origineMaterie'
  | 'caratteristiche'
  | 'trasformazione'
  | 'confezionamento'
  | 'distribuzione'
  | 'criteri'
  | 'usoPrevisto'
  | 'consumatori'
>;

export async function leggiSchedaProdotto(
  tx: Tx,
  ricettaId: string,
): Promise<RigaSchedaProdotto | null> {
  const [r] = await tx.select().from(schedaProdotto).where(eq(schedaProdotto.ricettaId, ricettaId));
  return r ?? null;
}

export function elencoSchedeProdotto(tx: Tx): Promise<RigaSchedaProdotto[]> {
  return tx.select().from(schedaProdotto);
}

export async function salvaSchedaProdotto(
  tx: Tx,
  tenantId: string,
  ricettaId: string,
  campi: CampiRigaSchedaProdotto & { aggiornatoDa: string },
): Promise<RigaSchedaProdotto> {
  const [r] = await tx
    .insert(schedaProdotto)
    .values({ tenantId, ricettaId, ...campi })
    .onConflictDoUpdate({
      target: [schedaProdotto.tenantId, schedaProdotto.ricettaId],
      set: { ...campi, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('scheda non salvata');
  return r;
}
