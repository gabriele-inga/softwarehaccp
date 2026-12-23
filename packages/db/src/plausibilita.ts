/**
 * F-407: intervalli «valore poco plausibile» dell'azienda (`intervallo_plausibilita`), dentro
 * `withTenant` (RLS tenant). Una riga per chiave, creata al primo salvataggio e mai cancellata:
 * `min`/`max` vuoti = vale il valore di esempio di @haccp/shared.
 */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { intervalloPlausibilita } from './schema.js';

export type RigaPlausibilita = typeof intervalloPlausibilita.$inferSelect;

export async function intervalliPlausibilitaAzienda(tx: Tx): Promise<RigaPlausibilita[]> {
  return tx.select().from(intervalloPlausibilita);
}

/** Crea o aggiorna l'intervallo di una chiave (`null` e `null` = torna all'esempio). */
export async function salvaIntervalloPlausibilita(
  tx: Tx,
  o: { tenantId: string; utenteId: string; chiave: string; min: number | null; max: number | null },
): Promise<RigaPlausibilita> {
  const [r] = await tx
    .insert(intervalloPlausibilita)
    .values({
      tenantId: o.tenantId,
      chiave: o.chiave,
      min: o.min,
      max: o.max,
      aggiornatoDa: o.utenteId,
    })
    .onConflictDoUpdate({
      target: [intervalloPlausibilita.tenantId, intervalloPlausibilita.chiave],
      set: { min: o.min, max: o.max, aggiornatoDa: o.utenteId, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('intervallo di plausibilità non salvato');
  return r;
}
