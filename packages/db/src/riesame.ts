/**
 * Riesame periodico del piano HACCP (F-228): configurazione della scadenza sul piano e registro
 * dei riesami, dentro `withTenant`. La sede è quella del piano (verificata dall'api).
 */
import { and, desc, eq, isNotNull, lte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { piano, riesamePiano } from './schema.js';
import type { ScadenzaDaValutare } from './scadenze.js';
import type { RigaPiano } from './piano-haccp.js';

export type RigaRiesame = typeof riesamePiano.$inferSelect;

/** Riesami del piano dal più recente. */
export function riesamiPiano(tx: Tx, pianoId: string): Promise<RigaRiesame[]> {
  return tx
    .select()
    .from(riesamePiano)
    .where(eq(riesamePiano.pianoId, pianoId))
    .orderBy(desc(riesamePiano.eseguitoIl), desc(riesamePiano.creatoIl));
}

export async function leggiRiesame(tx: Tx, id: string): Promise<RigaRiesame | null> {
  const [r] = await tx.select().from(riesamePiano).where(eq(riesamePiano.id, id));
  return r ?? null;
}

/** Ultimo riesame firmato del piano (per la modalità ispezione e la preparazione al controllo). */
export async function ultimoRiesameFirmato(tx: Tx, pianoId: string): Promise<RigaRiesame | null> {
  const [r] = await tx
    .select()
    .from(riesamePiano)
    .where(and(eq(riesamePiano.pianoId, pianoId), eq(riesamePiano.stato, 'firmato')))
    .orderBy(desc(riesamePiano.eseguitoIl), desc(riesamePiano.firmatoIl))
    .limit(1);
  return r ?? null;
}

export async function creaRiesame(
  tx: Tx,
  riga: Omit<
    typeof riesamePiano.$inferInsert,
    'id' | 'stato' | 'firmaId' | 'firmatoIl' | 'firmatoDa' | 'creatoIl' | 'aggiornatoIl'
  >,
): Promise<RigaRiesame> {
  const [r] = await tx.insert(riesamePiano).values(riga).returning();
  if (!r) throw new Error('riesame non creato');
  return r;
}

export async function aggiornaRiesame(
  tx: Tx,
  id: string,
  set: Partial<
    Omit<typeof riesamePiano.$inferInsert, 'id' | 'tenantId' | 'pianoId' | 'registratoDa'>
  >,
): Promise<RigaRiesame | null> {
  const [r] = await tx
    .update(riesamePiano)
    .set({ ...set, aggiornatoIl: sql`now()` })
    .where(eq(riesamePiano.id, id))
    .returning();
  return r ?? null;
}

/** Scadenza del riesame configurata sul piano. */
export async function configuraRiesamePiano(
  tx: Tx,
  pianoId: string,
  set: {
    riesameIntervallo?: unknown;
    riesameProssimoIl?: string | null;
    riesamePreavvisoGiorni?: number | null;
  },
): Promise<RigaPiano | null> {
  const [r] = await tx
    .update(piano)
    .set({ ...set, aggiornatoIl: sql`now()` })
    .where(eq(piano.id, pianoId))
    .returning();
  return r ?? null;
}

/** Piani con il prossimo riesame entro `entro` (avvisi di scadenza, F-070). */
export async function riesamiInScadenza(tx: Tx, entro: string): Promise<ScadenzaDaValutare[]> {
  const righe = await tx
    .select({
      id: piano.id,
      sedeId: piano.sedeId,
      nome: piano.titolo,
      scadenza: piano.riesameProssimoIl,
      preavvisoGiorni: piano.riesamePreavvisoGiorni,
    })
    .from(piano)
    .where(and(isNotNull(piano.riesameProssimoIl), lte(piano.riesameProssimoIl, entro)));
  return righe.map((r) => ({ ...r, scadenza: r.scadenza ?? '' }));
}
