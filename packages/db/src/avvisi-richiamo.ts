/**
 * F-249 (corsia A): avvisi al consumatore e di revoca dei richiami, dentro `withTenant` (la RLS
 * limita a tenant e sedi in ambito; le query filtrano comunque per sede e richiamo).
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { avvisoRichiamo } from './schema.js';

export type RigaAvvisoRichiamo = typeof avvisoRichiamo.$inferSelect;

export function elencoAvvisiRichiamo(
  tx: Tx,
  sedeId: string,
  richiamoId: string,
): Promise<RigaAvvisoRichiamo[]> {
  return tx
    .select()
    .from(avvisoRichiamo)
    .where(and(eq(avvisoRichiamo.sedeId, sedeId), eq(avvisoRichiamo.richiamoId, richiamoId)))
    .orderBy(asc(avvisoRichiamo.tipo));
}

export async function leggiAvvisoRichiamo(
  tx: Tx,
  sedeId: string,
  richiamoId: string,
  tipo: string,
): Promise<RigaAvvisoRichiamo | null> {
  const [r] = await tx
    .select()
    .from(avvisoRichiamo)
    .where(
      and(
        eq(avvisoRichiamo.sedeId, sedeId),
        eq(avvisoRichiamo.richiamoId, richiamoId),
        eq(avvisoRichiamo.tipo, tipo),
      ),
    );
  return r ?? null;
}

/** Crea o aggiorna l'avviso del tipo indicato (uno per tipo e richiamo). */
export async function salvaAvvisoRichiamo(
  tx: Tx,
  d: Pick<
    RigaAvvisoRichiamo,
    | 'tenantId'
    | 'sedeId'
    | 'richiamoId'
    | 'tipo'
    | 'campi'
    | 'foto1FileId'
    | 'foto2FileId'
    | 'canali'
    | 'promemoria'
    | 'aggiornatoDa'
  >,
): Promise<RigaAvvisoRichiamo> {
  const [r] = await tx
    .insert(avvisoRichiamo)
    .values(d)
    .onConflictDoUpdate({
      target: [avvisoRichiamo.tenantId, avvisoRichiamo.richiamoId, avvisoRichiamo.tipo],
      set: {
        campi: d.campi,
        foto1FileId: d.foto1FileId,
        foto2FileId: d.foto2FileId,
        canali: d.canali,
        promemoria: d.promemoria,
        aggiornatoDa: d.aggiornatoDa,
        aggiornatoIl: new Date(),
      },
    })
    .returning();
  if (!r) throw new Error('avviso di richiamo non salvato');
  return r;
}

/** Conta una stampa (prima generazione o ristampa); `null` se l'avviso non è della sede. */
export async function registraStampaAvvisoRichiamo(
  tx: Tx,
  sedeId: string,
  id: string,
): Promise<RigaAvvisoRichiamo | null> {
  const [r] = await tx
    .update(avvisoRichiamo)
    .set({ stampe: sql`${avvisoRichiamo.stampe} + 1`, ultimaStampaIl: new Date() })
    .where(and(eq(avvisoRichiamo.sedeId, sedeId), eq(avvisoRichiamo.id, id)))
    .returning();
  return r ?? null;
}
