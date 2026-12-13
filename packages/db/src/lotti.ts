/**
 * Materie prime e lotti ricevuti (F-139), dentro `withTenant`: la RLS limita i lotti alle sedi
 * in ambito.
 */
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  auditLog,
  ddt,
  fornitore,
  lotto,
  lottoBlocco,
  lottoCosto,
  lottoInterno,
  materiaPrima,
  scortaMinimaMateria,
} from './schema.js';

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
  d: Pick<RigaMateriaPrima, 'tenantId' | 'nome' | 'categoria' | 'unita' | 'fornitori'> &
    Partial<Pick<RigaMateriaPrima, 'durataGiorni'>>,
): Promise<RigaMateriaPrima | null> {
  const [r] = await tx.insert(materiaPrima).values(d).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaMateriaPrima(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<RigaMateriaPrima, 'nome' | 'categoria' | 'unita' | 'fornitori' | 'attiva' | 'durataGiorni'>
  >,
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
    .select({
      lotto,
      materia: materiaPrima.nome,
      fornitore: fornitore.ragioneSociale,
      motivoBlocco: lottoBlocco.motivo,
      codiceInterno: lottoInterno.codice,
      costoUnitario: lottoCosto.costoUnitario,
      unitaCosto: lottoCosto.unita,
    })
    .from(lotto)
    .innerJoin(materiaPrima, eq(materiaPrima.id, lotto.materiaPrimaId))
    .leftJoin(fornitore, eq(fornitore.id, lotto.fornitoreId))
    .leftJoin(lottoBlocco, eq(lottoBlocco.lottoId, lotto.id))
    .leftJoin(lottoInterno, eq(lottoInterno.lottoId, lotto.id))
    .leftJoin(lottoCosto, eq(lottoCosto.lottoId, lotto.id))
    .where(
      and(
        eq(lotto.sedeId, sedeId),
        f.giacenza ? isNull(lotto.esauritoIl) : undefined,
        f.materiaPrimaId ? eq(lotto.materiaPrimaId, f.materiaPrimaId) : undefined,
        f.registrazioneId ? eq(lotto.registrazioneId, f.registrazioneId) : undefined,
        f.id ? eq(lotto.id, f.id) : undefined,
        // F-240: anche il codice lotto interno.
        f.codice
          ? or(
              ilike(lotto.codice, `%${f.codice.replace(/[%_\\]/g, (c) => `\\${c}`)}%`),
              ilike(lottoInterno.codice, `%${f.codice.replace(/[%_\\]/g, (c) => `\\${c}`)}%`),
            )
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

/** F-206: blocco di un lotto ricevuto (null: non bloccato). */
export async function leggiBloccoLotto(tx: Tx, lottoId: string) {
  const [r] = await tx.select().from(lottoBlocco).where(eq(lottoBlocco.lottoId, lottoId));
  return r ?? null;
}

/** F-206: blocca un lotto ricevuto; false se era già bloccato. */
export async function bloccaLotto(
  tx: Tx,
  v: { tenantId: string; sedeId: string; lottoId: string; motivo: string; utenteId: string },
): Promise<boolean> {
  const r = await tx
    .insert(lottoBlocco)
    .values({
      tenantId: v.tenantId,
      sedeId: v.sedeId,
      lottoId: v.lottoId,
      motivo: v.motivo,
      bloccatoDa: v.utenteId,
    })
    .onConflictDoNothing()
    .returning({ id: lottoBlocco.id });
  return r.length > 0;
}

/** F-206: sblocca un lotto ricevuto; false se non era bloccato. */
export async function sbloccaLotto(tx: Tx, lottoId: string): Promise<boolean> {
  const r = await tx
    .delete(lottoBlocco)
    .where(eq(lottoBlocco.lottoId, lottoId))
    .returning({ id: lottoBlocco.id });
  return r.length > 0;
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

export type RigaScortaMinima = typeof scortaMinimaMateria.$inferSelect;

/** F-241: scorte minime della sede con il nome della materia prima. */
export function elencoScorteMinime(tx: Tx, sedeId: string) {
  return tx
    .select({
      scorta: scortaMinimaMateria,
      materia: materiaPrima.nome,
      attiva: materiaPrima.attiva,
    })
    .from(scortaMinimaMateria)
    .innerJoin(materiaPrima, eq(materiaPrima.id, scortaMinimaMateria.materiaPrimaId))
    .where(eq(scortaMinimaMateria.sedeId, sedeId))
    .orderBy(asc(materiaPrima.nome));
}

/** F-241: lotti non esauriti della sede per le materie prime indicate (per la giacenza). */
export function lottiInGiacenza(tx: Tx, sedeId: string, materiaIds: readonly string[]) {
  if (materiaIds.length === 0) return Promise.resolve([]);
  return tx
    .select({
      materiaPrimaId: lotto.materiaPrimaId,
      quantita: lotto.quantita,
      unita: lotto.unita,
    })
    .from(lotto)
    .where(
      and(
        eq(lotto.sedeId, sedeId),
        isNull(lotto.esauritoIl),
        inArray(lotto.materiaPrimaId, [...materiaIds]),
      ),
    );
}

export async function leggiScortaMinima(
  tx: Tx,
  sedeId: string,
  materiaPrimaId: string,
): Promise<RigaScortaMinima | null> {
  const [r] = await tx
    .select()
    .from(scortaMinimaMateria)
    .where(
      and(
        eq(scortaMinimaMateria.sedeId, sedeId),
        eq(scortaMinimaMateria.materiaPrimaId, materiaPrimaId),
      ),
    );
  return r ?? null;
}

/** F-241: imposta (o aggiorna) la scorta minima di una materia prima nella sede. */
export async function salvaScortaMinima(
  tx: Tx,
  d: Pick<
    RigaScortaMinima,
    'tenantId' | 'sedeId' | 'materiaPrimaId' | 'minimo' | 'unita' | 'aggiornatoDa'
  >,
): Promise<RigaScortaMinima> {
  const [r] = await tx
    .insert(scortaMinimaMateria)
    .values(d)
    .onConflictDoUpdate({
      target: [
        scortaMinimaMateria.tenantId,
        scortaMinimaMateria.sedeId,
        scortaMinimaMateria.materiaPrimaId,
      ],
      set: {
        minimo: d.minimo,
        unita: d.unita,
        aggiornatoDa: d.aggiornatoDa,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning();
  if (!r) throw new Error('Scorta minima non salvata');
  return r;
}

/** F-241: toglie la scorta minima (la storia resta nell'audit log). */
export async function eliminaScortaMinima(tx: Tx, id: string): Promise<void> {
  await tx.delete(scortaMinimaMateria).where(eq(scortaMinimaMateria.id, id));
}

/** F-242: azioni dell'audit con cui si registrano stampa e ristampa dell'etichetta del lotto. */
export const AZIONI_STAMPA_ETICHETTA_LOTTO = ['stampa_etichetta', 'ristampa_etichetta'] as const;

/**
 * F-242: stampe e ristampe dell'etichetta di un lotto, lette dall'audit (la RLS di `audit_log`
 * mostra solo le righe delle sedi in ambito: chi vede il lotto vede anche le sue stampe).
 */
export async function stampeEtichettaLotto(
  tx: Tx,
  lottoId: string,
): Promise<{ numero: number; ultima: Date | null }> {
  const [r] = await tx
    .select({
      numero: sql<number>`count(*)::int`,
      ultima: sql<Date | null>`max(${auditLog.il})`.mapWith((v: string | Date | null) =>
        v === null ? null : new Date(v),
      ),
    })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.entitaTipo, 'lotto'),
        eq(auditLog.entitaId, lottoId),
        inArray(auditLog.azione, [...AZIONI_STAMPA_ETICHETTA_LOTTO]),
      ),
    );
  return { numero: r?.numero ?? 0, ultima: r?.ultima ?? null };
}
