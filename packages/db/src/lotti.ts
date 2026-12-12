/**
 * Materie prime e lotti ricevuti (F-139), dentro `withTenant`: la RLS limita i lotti alle sedi
 * in ambito.
 */
import { and, asc, desc, eq, gte, ilike, isNull, lte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { ddt, fornitore, lotto, materiaPrima } from './schema.js';

export type RigaMateriaPrima = typeof materiaPrima.$inferSelect;
export type RigaLotto = typeof lotto.$inferSelect;

export function elencoMateriePrime(tx: Tx, tutte = false): Promise<RigaMateriaPrima[]> {
  return tx
    .select()
    .from(materiaPrima)
    .where(tutte ? undefined : eq(materiaPrima.attiva, true))
    .orderBy(asc(materiaPrima.nome));
}

export async function leggiMateriaPrima(tx: Tx, id: string): Promise<RigaMateriaPrima | null> {
  const [r] = await tx.select().from(materiaPrima).where(eq(materiaPrima.id, id));
  return r ?? null;
}

export async function creaMateriaPrima(
  tx: Tx,
  d: Pick<RigaMateriaPrima, 'tenantId' | 'nome' | 'categoria' | 'unita' | 'fornitori'>,
): Promise<RigaMateriaPrima | null> {
  const [r] = await tx.insert(materiaPrima).values(d).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaMateriaPrima(
  tx: Tx,
  id: string,
  campi: Partial<Pick<RigaMateriaPrima, 'nome' | 'categoria' | 'unita' | 'fornitori' | 'attiva'>>,
): Promise<RigaMateriaPrima | null> {
  const [r] = await tx
    .update(materiaPrima)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(materiaPrima.id, id))
    .returning();
  return r ?? null;
}

export async function creaLotti(
  tx: Tx,
  righe: readonly (typeof lotto.$inferInsert)[],
): Promise<RigaLotto[]> {
  if (righe.length === 0) return [];
  return tx
    .insert(lotto)
    .values([...righe])
    .returning();
}

export async function leggiLotto(tx: Tx, id: string): Promise<RigaLotto | null> {
  const [r] = await tx.select().from(lotto).where(eq(lotto.id, id));
  return r ?? null;
}

/** Lotti della sede (solo in giacenza se richiesto), per materia prima e scadenza. */
export function elencoLotti(
  tx: Tx,
  sedeId: string,
  f: {
    giacenza?: boolean;
    materiaPrimaId?: string | undefined;
    registrazioneId?: string;
    /** F-143: parte del codice del lotto (senza distinzione di maiuscole). */
    codice?: string | undefined;
    id?: string;
  } = {},
) {
  return tx
    .select({ lotto, materia: materiaPrima.nome, fornitore: fornitore.ragioneSociale })
    .from(lotto)
    .innerJoin(materiaPrima, eq(materiaPrima.id, lotto.materiaPrimaId))
    .leftJoin(fornitore, eq(fornitore.id, lotto.fornitoreId))
    .where(
      and(
        eq(lotto.sedeId, sedeId),
        f.giacenza ? isNull(lotto.esauritoIl) : undefined,
        f.materiaPrimaId ? eq(lotto.materiaPrimaId, f.materiaPrimaId) : undefined,
        f.registrazioneId ? eq(lotto.registrazioneId, f.registrazioneId) : undefined,
        f.id ? eq(lotto.id, f.id) : undefined,
        f.codice
          ? ilike(lotto.codice, `%${f.codice.replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
          : undefined,
      ),
    )
    .orderBy(asc(materiaPrima.nome), sql`${lotto.scadenza} asc nulls last`, asc(lotto.ricevutoIl))
    .limit(2000);
}

export async function segnaLottoEsaurito(
  tx: Tx,
  id: string,
  esaurito: boolean,
): Promise<RigaLotto | null> {
  const [r] = await tx
    .update(lotto)
    .set({ esauritoIl: esaurito ? sql`now()` : null })
    .where(eq(lotto.id, id))
    .returning();
  return r ?? null;
}

/** F-206: blocca (con motivo e autore) o sblocca un lotto ricevuto. */
export async function impostaBloccoLotto(
  tx: Tx,
  id: string,
  blocco: { utenteId: string; motivo: string } | null,
): Promise<RigaLotto | null> {
  const [r] = await tx
    .update(lotto)
    .set(
      blocco
        ? { bloccatoIl: sql`now()`, bloccatoDa: blocco.utenteId, motivoBlocco: blocco.motivo }
        : { bloccatoIl: null, bloccatoDa: null, motivoBlocco: null },
    )
    .where(eq(lotto.id, id))
    .returning();
  return r ?? null;
}

export type RigaDdt = typeof ddt.$inferSelect;

export async function creaDdt(tx: Tx, d: typeof ddt.$inferInsert): Promise<RigaDdt> {
  const [r] = await tx.insert(ddt).values(d).returning();
  if (!r) throw new Error('DDT non salvato');
  return r;
}

/** F-140: DDT della sede, dal più recente, con il nome del fornitore. */
export function elencoDdt(
  tx: Tx,
  sedeId: string,
  f: {
    fornitoreId?: string | undefined;
    numero?: string | undefined;
    dal?: string | undefined;
    al?: string | undefined;
    registrazioneId?: string | undefined;
  } = {},
) {
  return tx
    .select({ ddt, fornitore: fornitore.ragioneSociale })
    .from(ddt)
    .leftJoin(fornitore, eq(fornitore.id, ddt.fornitoreId))
    .where(
      and(
        eq(ddt.sedeId, sedeId),
        f.fornitoreId ? eq(ddt.fornitoreId, f.fornitoreId) : undefined,
        f.numero
          ? ilike(ddt.numero, `%${f.numero.replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
          : undefined,
        f.dal ? gte(ddt.data, f.dal) : undefined,
        f.al ? lte(ddt.data, f.al) : undefined,
        f.registrazioneId ? eq(ddt.registrazioneId, f.registrazioneId) : undefined,
      ),
    )
    .orderBy(desc(ddt.data), desc(ddt.creatoIl))
    .limit(500);
}
