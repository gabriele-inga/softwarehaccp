/**
 * Audit interni (F-098): checklist dell'azienda e verifiche delle sedi, dentro `withTenant`
 * (la RLS limita le verifiche alle sedi in ambito).
 */
import { and, asc, desc, eq, gte, lt, lte, ne, or, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { checklistVerifica, verificaInterna } from './schema.js';

export type RigaChecklistVerifica = typeof checklistVerifica.$inferSelect;
export type RigaVerificaInterna = typeof verificaInterna.$inferSelect;

export function elencoChecklistVerifica(tx: Tx, tutte = false): Promise<RigaChecklistVerifica[]> {
  return tx
    .select()
    .from(checklistVerifica)
    .where(tutte ? undefined : eq(checklistVerifica.attiva, true))
    .orderBy(asc(checklistVerifica.nome));
}

export async function leggiChecklistVerifica(
  tx: Tx,
  id: string,
): Promise<RigaChecklistVerifica | null> {
  const [r] = await tx.select().from(checklistVerifica).where(eq(checklistVerifica.id, id));
  return r ?? null;
}

export async function creaChecklistVerifica(
  tx: Tx,
  d: typeof checklistVerifica.$inferInsert,
): Promise<RigaChecklistVerifica | null> {
  const [r] = await tx.insert(checklistVerifica).values(d).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaChecklistVerifica(
  tx: Tx,
  id: string,
  campi: Partial<Pick<RigaChecklistVerifica, 'nome' | 'descrizione' | 'voci' | 'attiva'>>,
): Promise<RigaChecklistVerifica | null> {
  const [r] = await tx
    .update(checklistVerifica)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(checklistVerifica.id, id))
    .returning();
  return r ?? null;
}

export function elencoVerificheInterne(tx: Tx, sedeId: string): Promise<RigaVerificaInterna[]> {
  return tx
    .select()
    .from(verificaInterna)
    .where(eq(verificaInterna.sedeId, sedeId))
    .orderBy(desc(verificaInterna.pianificataIl), desc(verificaInterna.creatoIl))
    .limit(500);
}

export async function leggiVerificaInterna(
  tx: Tx,
  id: string,
): Promise<RigaVerificaInterna | null> {
  const [r] = await tx.select().from(verificaInterna).where(eq(verificaInterna.id, id));
  return r ?? null;
}

export async function creaVerificaInterna(
  tx: Tx,
  d: typeof verificaInterna.$inferInsert,
): Promise<RigaVerificaInterna> {
  const [r] = await tx.insert(verificaInterna).values(d).returning();
  if (!r) throw new Error('verifica non inserita');
  return r;
}

/** Aggiorna solo una verifica ancora pianificata (null se nel frattempo è cambiata). */
export async function aggiornaVerificaInterna(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaVerificaInterna,
      'esiti' | 'auditore' | 'note' | 'stato' | 'eseguitaIl' | 'completataDa' | 'pianificataIl'
    >
  >,
): Promise<RigaVerificaInterna | null> {
  const [r] = await tx
    .update(verificaInterna)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(verificaInterna.id, id), eq(verificaInterna.stato, 'pianificata')))
    .returning();
  return r ?? null;
}

/**
 * F-163: audit interni non annullati della sede pianificati nel periodo (giorni locali) o
 * eseguiti tra `da` e `a`.
 */
export function verificheDelPeriodo(
  tx: Tx,
  sedeId: string,
  p: { dal: string; al: string; da: Date; a: Date },
): Promise<RigaVerificaInterna[]> {
  return tx
    .select()
    .from(verificaInterna)
    .where(
      and(
        eq(verificaInterna.sedeId, sedeId),
        ne(verificaInterna.stato, 'annullata'),
        or(
          and(gte(verificaInterna.pianificataIl, p.dal), lte(verificaInterna.pianificataIl, p.al)),
          and(gte(verificaInterna.eseguitaIl, p.da), lt(verificaInterna.eseguitaIl, p.a)),
        ),
      ),
    )
    .orderBy(asc(verificaInterna.pianificataIl));
}
