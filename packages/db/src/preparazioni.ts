/**
 * Ricette e preparazioni (F-142), dentro `withTenant`: la RLS limita preparazioni e
 * ingredienti alle sedi in ambito.
 */
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, gte, like, lt, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  fornitore,
  lotto,
  materiaPrima,
  preparazione,
  preparazioneIngrediente,
  ricetta,
} from './schema.js';

export type RigaRicetta = typeof ricetta.$inferSelect;
export type RigaPreparazione = typeof preparazione.$inferSelect;

export function elencoRicette(tx: Tx, tutte = false): Promise<RigaRicetta[]> {
  return tx
    .select()
    .from(ricetta)
    .where(tutte ? undefined : eq(ricetta.attiva, true))
    .orderBy(asc(ricetta.nome));
}

export async function leggiRicetta(tx: Tx, id: string): Promise<RigaRicetta | null> {
  const [r] = await tx.select().from(ricetta).where(eq(ricetta.id, id));
  return r ?? null;
}

export async function creaRicetta(
  tx: Tx,
  d: Pick<RigaRicetta, 'tenantId' | 'nome' | 'ingredienti' | 'note'>,
): Promise<RigaRicetta | null> {
  const [r] = await tx.insert(ricetta).values(d).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaRicetta(
  tx: Tx,
  id: string,
  campi: Partial<Pick<RigaRicetta, 'nome' | 'ingredienti' | 'note' | 'attiva'>>,
): Promise<RigaRicetta | null> {
  const [r] = await tx
    .update(ricetta)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(ricetta.id, id))
    .returning();
  return r ?? null;
}

/** Prossimo lotto interno del giorno nella sede: `AAAAMMGG-n`. */
export async function prossimoLottoInterno(
  tx: Tx,
  sedeId: string,
  giorno: string,
): Promise<string> {
  const prefisso = giorno.replaceAll('-', '');
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(preparazione)
    .where(and(eq(preparazione.sedeId, sedeId), like(preparazione.lottoInterno, `${prefisso}-%`)));
  return `${prefisso}-${String((r?.n ?? 0) + 1)}`;
}

export async function creaPreparazione(
  tx: Tx,
  d: typeof preparazione.$inferInsert,
  ingredienti: readonly { lottoId: string | null; daPreparazioneId: string | null }[],
): Promise<RigaPreparazione | null> {
  const [p] = await tx.insert(preparazione).values(d).onConflictDoNothing().returning();
  if (!p) return null;
  if (ingredienti.length > 0)
    await tx.insert(preparazioneIngrediente).values(
      ingredienti.map((i) => ({
        tenantId: p.tenantId,
        sedeId: p.sedeId,
        preparazioneId: p.id,
        ...i,
      })),
    );
  return p;
}

export async function leggiPreparazione(tx: Tx, id: string): Promise<RigaPreparazione | null> {
  const [r] = await tx.select().from(preparazione).where(eq(preparazione.id, id));
  return r ?? null;
}

/** Preparazioni della sede (più recenti prima), con il numero di ingredienti. */
export function elencoPreparazioni(
  tx: Tx,
  sedeId: string,
  f: { da?: Date | undefined; a?: Date | undefined } = {},
) {
  return tx
    .select({
      preparazione,
      ricetta: ricetta.nome,
      ingredienti: sql<number>`(select count(*)::int from preparazione_ingrediente i where i.preparazione_id = ${preparazione.id})`,
    })
    .from(preparazione)
    .leftJoin(ricetta, eq(ricetta.id, preparazione.ricettaId))
    .where(
      and(
        eq(preparazione.sedeId, sedeId),
        f.da ? gte(preparazione.preparataIl, f.da) : undefined,
        f.a ? lt(preparazione.preparataIl, f.a) : undefined,
      ),
    )
    .orderBy(desc(preparazione.preparataIl))
    .limit(500);
}

const origine = alias(preparazione, 'origine');

/** Ingredienti diretti di una preparazione: lotti ricevuti o altre preparazioni. */
export function ingredientiDi(tx: Tx, preparazioneId: string) {
  return tx
    .select({
      lottoId: preparazioneIngrediente.lottoId,
      codiceLotto: lotto.codice,
      materia: materiaPrima.nome,
      scadenza: lotto.scadenza,
      fornitoreId: lotto.fornitoreId,
      fornitore: fornitore.ragioneSociale,
      daPreparazioneId: preparazioneIngrediente.daPreparazioneId,
      preparazione: origine.nome,
      lottoInterno: origine.lottoInterno,
    })
    .from(preparazioneIngrediente)
    .leftJoin(lotto, eq(lotto.id, preparazioneIngrediente.lottoId))
    .leftJoin(materiaPrima, eq(materiaPrima.id, lotto.materiaPrimaId))
    .leftJoin(fornitore, eq(fornitore.id, lotto.fornitoreId))
    .leftJoin(origine, eq(origine.id, preparazioneIngrediente.daPreparazioneId))
    .where(eq(preparazioneIngrediente.preparazioneId, preparazioneId))
    .orderBy(asc(materiaPrima.nome), asc(origine.nome));
}
