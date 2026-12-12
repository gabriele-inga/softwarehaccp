/**
 * Procedure operative dell'azienda (F-231): testo di lavoro e versioni approvate, dentro
 * `withTenant` (RLS: tenant e ambito sede; le procedure aziendali hanno `sede_id` nullo).
 */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { modelloRegistro, procedura, proceduraVersione, puntoControllo } from './schema.js';

export type RigaProcedura = typeof procedura.$inferSelect;
export type RigaVersioneProcedura = typeof proceduraVersione.$inferSelect;

/** Procedure visibili (aziendali e delle sedi dell'ambito), per titolo. */
export function elencoProcedure(tx: Tx): Promise<RigaProcedura[]> {
  return tx.select().from(procedura).orderBy(asc(procedura.titolo), asc(procedura.creatoIl));
}

export async function leggiProcedura(tx: Tx, id: string): Promise<RigaProcedura | null> {
  const [r] = await tx.select().from(procedura).where(eq(procedura.id, id));
  return r ?? null;
}

export async function creaProcedura(
  tx: Tx,
  riga: Omit<
    typeof procedura.$inferInsert,
    'id' | 'stato' | 'archiviata' | 'creatoIl' | 'aggiornatoIl'
  >,
): Promise<RigaProcedura> {
  const [r] = await tx.insert(procedura).values(riga).returning();
  if (!r) throw new Error('procedura non creata');
  return r;
}

export async function aggiornaProcedura(
  tx: Tx,
  id: string,
  set: Partial<
    Omit<typeof procedura.$inferInsert, 'id' | 'tenantId' | 'sedeId' | 'creataDa' | 'creatoIl'>
  >,
): Promise<RigaProcedura | null> {
  const [r] = await tx
    .update(procedura)
    .set({ ...set, aggiornatoIl: sql`now()` })
    .where(eq(procedura.id, id))
    .returning();
  return r ?? null;
}

/** Versioni approvate della procedura, dalla più recente (la prima è quella in vigore). */
export function versioniProcedura(tx: Tx, proceduraId: string): Promise<RigaVersioneProcedura[]> {
  return tx
    .select()
    .from(proceduraVersione)
    .where(eq(proceduraVersione.proceduraId, proceduraId))
    .orderBy(desc(proceduraVersione.numero));
}

/** Versione in vigore (la più recente) di ogni procedura visibile. */
export async function versioniInVigore(tx: Tx): Promise<Map<string, RigaVersioneProcedura>> {
  const righe = await tx
    .selectDistinctOn([proceduraVersione.proceduraId])
    .from(proceduraVersione)
    .orderBy(proceduraVersione.proceduraId, desc(proceduraVersione.numero));
  return new Map(righe.map((r) => [r.proceduraId, r]));
}

export async function creaVersioneProcedura(
  tx: Tx,
  riga: Omit<typeof proceduraVersione.$inferInsert, 'id' | 'approvataIl'>,
): Promise<RigaVersioneProcedura> {
  const [r] = await tx.insert(proceduraVersione).values(riga).returning();
  if (!r) throw new Error('versione della procedura non creata');
  return r;
}

/** Modelli di registro dell'azienda con questi id (nome e template di partenza). */
export function modelliRegistroPerId(
  tx: Tx,
  ids: readonly string[],
): Promise<{ id: string; nome: string; template: string | null; attivo: boolean }[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return tx
    .select({
      id: modelloRegistro.id,
      nome: modelloRegistro.nome,
      template: modelloRegistro.template,
      attivo: modelloRegistro.attivo,
    })
    .from(modelloRegistro)
    .where(inArray(modelloRegistro.id, [...ids]));
}

/** Modelli di registro attivi nati da questi template di sistema (collegamenti proposti). */
export function modelliRegistroDaTemplate(
  tx: Tx,
  template: readonly string[],
): Promise<{ id: string }[]> {
  if (template.length === 0) return Promise.resolve([]);
  return tx
    .select({ id: modelloRegistro.id })
    .from(modelloRegistro)
    .where(and(inArray(modelloRegistro.template, [...template]), eq(modelloRegistro.attivo, true)))
    .orderBy(asc(modelloRegistro.nome));
}

/** Punti di controllo visibili con questi id (nome e sede). */
export function puntiControlloPerId(
  tx: Tx,
  ids: readonly string[],
): Promise<{ id: string; nome: string; sedeId: string }[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return tx
    .select({ id: puntoControllo.id, nome: puntoControllo.nome, sedeId: puntoControllo.sedeId })
    .from(puntoControllo)
    .where(inArray(puntoControllo.id, [...ids]));
}
