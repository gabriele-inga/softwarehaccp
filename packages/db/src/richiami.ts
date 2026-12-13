/**
 * F-244 (corsia A): registro di simulazioni, ritiri e richiami della sede, dentro `withTenant`
 * (la RLS limita a tenant e sedi in ambito; le query filtrano comunque per sede).
 */
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Tx } from './client.js';
import { richiamo } from './schema.js';

export type RigaRichiamo = typeof richiamo.$inferSelect;

export function elencoRichiami(tx: Tx, sedeId: string): Promise<RigaRichiamo[]> {
  return tx
    .select()
    .from(richiamo)
    .where(eq(richiamo.sedeId, sedeId))
    .orderBy(desc(richiamo.apertoIl))
    .limit(500);
}

export async function leggiRichiamo(
  tx: Tx,
  sedeId: string,
  id: string,
): Promise<RigaRichiamo | null> {
  const [r] = await tx
    .select()
    .from(richiamo)
    .where(and(eq(richiamo.sedeId, sedeId), eq(richiamo.id, id)));
  return r ?? null;
}

export async function creaRichiamo(
  tx: Tx,
  d: Pick<
    RigaRichiamo,
    | 'tenantId'
    | 'sedeId'
    | 'tipo'
    | 'lottoId'
    | 'lottoProduzioneId'
    | 'origineCodice'
    | 'motivo'
    | 'albero'
    | 'apertoDa'
  >,
): Promise<RigaRichiamo> {
  const [r] = await tx.insert(richiamo).values(d).returning();
  if (!r) throw new Error('richiamo non creato');
  return r;
}

export async function impostaLottiBloccati(tx: Tx, id: string, n: number): Promise<void> {
  await tx.update(richiamo).set({ lottiBloccati: n }).where(eq(richiamo.id, id));
}

/** Chiude un richiamo aperto; `null` se era già chiuso (o non è della sede). */
export async function chiudiRichiamo(
  tx: Tx,
  sedeId: string,
  id: string,
  d: { chiusoDa: string; esito: string },
): Promise<RigaRichiamo | null> {
  const [r] = await tx
    .update(richiamo)
    .set({ chiusoDa: d.chiusoDa, esito: d.esito, chiusoIl: new Date() })
    .where(and(eq(richiamo.sedeId, sedeId), eq(richiamo.id, id), isNull(richiamo.chiusoIl)))
    .returning();
  return r ?? null;
}
