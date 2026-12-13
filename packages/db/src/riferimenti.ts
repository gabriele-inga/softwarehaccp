/** Riferimenti normativi (F-065): catalogo del tenant e associazioni, dentro `withTenant`. */
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { riferimentoCollegamento, riferimentoNormativo } from './schema.js';

export type RigaRiferimento = typeof riferimentoNormativo.$inferSelect;
export type CampiRiferimento = Pick<
  RigaRiferimento,
  'titolo' | 'estremi' | 'articolo' | 'url' | 'note' | 'verificatoIl'
>;

export function elencoRiferimenti(tx: Tx): Promise<RigaRiferimento[]> {
  return tx.select().from(riferimentoNormativo).orderBy(asc(riferimentoNormativo.titolo));
}

export async function leggiRiferimento(tx: Tx, id: string): Promise<RigaRiferimento | null> {
  const [r] = await tx.select().from(riferimentoNormativo).where(eq(riferimentoNormativo.id, id));
  return r ?? null;
}

/** F-105: riferimenti del tenant importati dal catalogo di piattaforma, per codice. */
export async function riferimentiDaCatalogo(tx: Tx): Promise<Map<string, string>> {
  const righe = await tx
    .select({ id: riferimentoNormativo.id, codice: riferimentoNormativo.codiceCatalogo })
    .from(riferimentoNormativo)
    .where(isNotNull(riferimentoNormativo.codiceCatalogo));
  return new Map(righe.flatMap((r) => (r.codice ? [[r.codice, r.id] as const] : [])));
}

/**
 * F-105: importa voci del catalogo di piattaforma; quelle già presenti (stesso codice) restano
 * come sono, anche se modificate dall'azienda. Restituisce solo le righe nuove.
 */
export async function importaRiferimenti(
  tx: Tx,
  tenantId: string,
  voci: readonly (CampiRiferimento & { codiceCatalogo: string })[],
): Promise<RigaRiferimento[]> {
  if (voci.length === 0) return [];
  return tx
    .insert(riferimentoNormativo)
    .values(voci.map((v) => ({ ...v, tenantId })))
    .onConflictDoNothing({
      target: [riferimentoNormativo.tenantId, riferimentoNormativo.codiceCatalogo],
    })
    .returning();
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
