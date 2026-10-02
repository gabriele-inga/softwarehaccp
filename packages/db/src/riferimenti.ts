/** Riferimenti normativi (F-065): catalogo del tenant e associazioni, dentro `withTenant`. */
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { riferimentoCollegamento, riferimentoNormativo } from './schema.js';

export type RigaRiferimento = typeof riferimentoNormativo.$inferSelect;
export type CampiRiferimento = Pick<
  RigaRiferimento,
  'titolo' | 'estremi' | 'articolo' | 'url' | 'note'
>;

export function elencoRiferimenti(tx: Tx): Promise<RigaRiferimento[]> {
  return tx.select().from(riferimentoNormativo).orderBy(asc(riferimentoNormativo.titolo));
}

export async function leggiRiferimento(tx: Tx, id: string): Promise<RigaRiferimento | null> {
  const [r] = await tx.select().from(riferimentoNormativo).where(eq(riferimentoNormativo.id, id));
  return r ?? null;
}

export async function creaRiferimento(
  tx: Tx,
  riga: CampiRiferimento & { tenantId: string },
): Promise<RigaRiferimento> {
  const [r] = await tx.insert(riferimentoNormativo).values(riga).returning();
  if (!r) throw new Error('riferimento non creato');
  return r;
}

export async function modificaRiferimento(
  tx: Tx,
  id: string,
  campi: Partial<CampiRiferimento>,
): Promise<RigaRiferimento | null> {
  const [r] = await tx
    .update(riferimentoNormativo)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(riferimentoNormativo.id, id))
    .returning();
  return r ?? null;
}

/** Elimina il riferimento (le associazioni vanno via con lui). */
export async function eliminaRiferimento(tx: Tx, id: string): Promise<void> {
  await tx.delete(riferimentoNormativo).where(eq(riferimentoNormativo.id, id));
}

/** Riferimenti collegati a un'entità. */
export function riferimentiDi(tx: Tx, entitaTipo: string, entitaId: string) {
  return tx
    .select({ riferimento: riferimentoNormativo })
    .from(riferimentoCollegamento)
    .innerJoin(
      riferimentoNormativo,
      eq(riferimentoNormativo.id, riferimentoCollegamento.riferimentoId),
    )
    .where(
      and(
        eq(riferimentoCollegamento.entitaTipo, entitaTipo),
        eq(riferimentoCollegamento.entitaId, entitaId),
      ),
    )
    .orderBy(asc(riferimentoNormativo.titolo))
    .then((righe) => righe.map((r) => r.riferimento));
}

/** Collegamenti di più entità dello stesso tipo (per gli elenchi). */
export function collegamentiDi(tx: Tx, entitaTipo: string, entitaIds: readonly string[]) {
  if (entitaIds.length === 0) return Promise.resolve([]);
  return tx
    .select()
    .from(riferimentoCollegamento)
    .where(
      and(
        eq(riferimentoCollegamento.entitaTipo, entitaTipo),
        inArray(riferimentoCollegamento.entitaId, [...entitaIds]),
      ),
    );
}

/** Sostituisce i riferimenti collegati all'entità; restituisce gli id precedenti. */
export async function sostituisciCollegamenti(
  tx: Tx,
  d: { tenantId: string; entitaTipo: string; entitaId: string; riferimenti: readonly string[] },
): Promise<string[]> {
  const prima = await tx
    .delete(riferimentoCollegamento)
    .where(
      and(
        eq(riferimentoCollegamento.entitaTipo, d.entitaTipo),
        eq(riferimentoCollegamento.entitaId, d.entitaId),
      ),
    )
    .returning({ id: riferimentoCollegamento.riferimentoId });
  if (d.riferimenti.length > 0) {
    await tx.insert(riferimentoCollegamento).values(
      d.riferimenti.map((riferimentoId) => ({
        tenantId: d.tenantId,
        riferimentoId,
        entitaTipo: d.entitaTipo,
        entitaId: d.entitaId,
      })),
    );
  }
  return prima.map((r) => r.id);
}
