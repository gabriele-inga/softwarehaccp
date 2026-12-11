/**
 * Schede delle materie prime (F-301, corsia B), dentro `withTenant`: dato aziendale, la RLS
 * limita al tenant. Una riga per materia prima (upsert); l'anagrafica resta in `lotti.ts` (A).
 */
import { asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { materiaPrima, materiaPrimaScheda } from './schema.js';

export type RigaMateriaPrimaScheda = typeof materiaPrimaScheda.$inferSelect;
export type CampiMateriaPrimaScheda = Omit<
  typeof materiaPrimaScheda.$inferInsert,
  'id' | 'tenantId' | 'materiaPrimaId' | 'creatoIl' | 'aggiornatoIl'
>;

/** Materie prime con la loro scheda (null se mai compilata), in ordine di nome. */
export function elencoSchedeMaterie(tx: Tx, tutte = false) {
  return tx
    .select({ materia: materiaPrima, scheda: materiaPrimaScheda })
    .from(materiaPrima)
    .leftJoin(materiaPrimaScheda, eq(materiaPrimaScheda.materiaPrimaId, materiaPrima.id))
    .where(tutte ? undefined : eq(materiaPrima.attiva, true))
    .orderBy(asc(materiaPrima.nome));
}

export async function leggiSchedaMateria(
  tx: Tx,
  materiaPrimaId: string,
): Promise<RigaMateriaPrimaScheda | null> {
  const [r] = await tx
    .select()
    .from(materiaPrimaScheda)
    .where(eq(materiaPrimaScheda.materiaPrimaId, materiaPrimaId));
  return r ?? null;
}

/** Crea o aggiorna la scheda (solo i campi passati cambiano). */
export async function salvaSchedaMateria(
  tx: Tx,
  tenantId: string,
  materiaPrimaId: string,
  campi: Partial<CampiMateriaPrimaScheda>,
): Promise<RigaMateriaPrimaScheda> {
  const [r] = await tx
    .insert(materiaPrimaScheda)
    .values({ tenantId, materiaPrimaId, ...campi })
    .onConflictDoUpdate({
      target: [materiaPrimaScheda.tenantId, materiaPrimaScheda.materiaPrimaId],
      set: { ...campi, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('scheda non salvata');
  return r;
}
