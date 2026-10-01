/** Override dei permessi (F-021): query dentro `withTenant` (RLS del tenant). */
import { eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { permessoOverride } from './schema.js';

export type RigaOverride = typeof permessoOverride.$inferSelect;
export interface VoceOverride {
  sedeId: string | null;
  funzionalita: string;
  livello: string;
  approvazione: boolean;
}

export function overrideMembership(tx: Tx, membershipId: string): Promise<RigaOverride[]> {
  return tx.select().from(permessoOverride).where(eq(permessoOverride.membershipId, membershipId));
}

/** Sostituisce tutti gli override della membership. */
export async function sostituisciOverride(
  tx: Tx,
  tenantId: string,
  membershipId: string,
  voci: readonly VoceOverride[],
): Promise<RigaOverride[]> {
  await tx.delete(permessoOverride).where(eq(permessoOverride.membershipId, membershipId));
  if (voci.length > 0) {
    await tx.insert(permessoOverride).values(voci.map((v) => ({ ...v, tenantId, membershipId })));
  }
  return overrideMembership(tx, membershipId);
}
