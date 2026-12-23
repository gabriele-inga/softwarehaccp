/**
 * Ricette e prodotti (F-142, esteso da F-300, corsia B), dentro `withTenant`: dato aziendale,
 * la RLS limita al tenant. I cicli tra semilavorati si controllano nell'api con `trovaCiclo`
 * dopo `bloccaComposizioni` (le scritture della composizione sono serializzate per tenant).
 */
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { materiaPrima, materiaPrimaScheda, ricetta, ricettaIngrediente } from './schema.js';

export type RigaRicetta = typeof ricetta.$inferSelect;
export type RigaRicettaIngrediente = typeof ricettaIngrediente.$inferSelect;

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
  d: Pick<RigaRicetta, 'tenantId' | 'nome' | 'note'> &
    Partial<
      Pick<
        RigaRicetta,
        'id' | 'tipo' | 'resaPercentuale' | 'pesoPorzioneG' | 'porzioniPerRicetta' | 'aggiornatoDa'
      >
    >,
): Promise<RigaRicetta | null> {
  const [r] = await tx.insert(ricetta).values(d).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaRicetta(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaRicetta,
      | 'nome'
      | 'note'
      | 'attiva'
      | 'tipo'
      | 'resaPercentuale'
      | 'pesoPorzioneG'
      | 'porzioniPerRicetta'
      | 'aggiornatoDa'
    >
  >,
): Promise<RigaRicetta | null> {
  const [r] = await tx
    .update(ricetta)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(ricetta.id, id))
    .returning();
  return r ?? null;
}

const sotto = alias(ricetta, 'sotto');

/** Righe della composizione delle ricette indicate, con il nome dell'ingrediente, in ordine. */
export async function composizioneDi(tx: Tx, ricettaIds: readonly string[]) {
  if (ricettaIds.length === 0) return [];
  const righe = await tx
    .select({
      ricettaId: ricettaIngrediente.ricettaId,
      posizione: ricettaIngrediente.posizione,
      materiaPrimaId: ricettaIngrediente.materiaPrimaId,
      sottoRicettaId: ricettaIngrediente.sottoRicettaId,
      materia: materiaPrima.nome,
      sottoRicetta: sotto.nome,
      quantita: ricettaIngrediente.quantita,
      unita: ricettaIngrediente.unita,
    })
    .from(ricettaIngrediente)
    .leftJoin(materiaPrima, eq(materiaPrima.id, ricettaIngrediente.materiaPrimaId))
    .leftJoin(sotto, eq(sotto.id, ricettaIngrediente.sottoRicettaId))
    .where(inArray(ricettaIngrediente.ricettaId, [...ricettaIds]))
    .orderBy(asc(ricettaIngrediente.ricettaId), asc(ricettaIngrediente.posizione));
  return righe.map((r) => ({
    ricettaId: r.ricettaId,
    posizione: r.posizione,
    materiaPrimaId: r.materiaPrimaId,
    sottoRicettaId: r.sottoRicettaId,
    nome: r.materia ?? r.sottoRicetta ?? '',
    quantita: r.quantita,
    unita: r.unita,
  }));
}

/**
 * Serializza le modifiche alla composizione delle ricette del tenant fino a fine transazione:
 * due salvataggi concorrenti (A usa B, B usa A) non possono passare entrambi il controllo dei
 * cicli.
 */
export async function bloccaComposizioni(tx: Tx): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('ricetta_composizione:' || app_tenant_id()::text))`,
  );
}

/**
 * F-411 (collaudo B-32): serializza fino a fine transazione la scelta del nome delle ricette del
 * tenant, così il controllo dei doppioni (senza maiuscole e spazi in più, nell'api) non lascia
 * passare due nomi «uguali» inviati insieme.
 */
export async function bloccaNomiRicette(tx: Tx): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('ricetta_nome:' || app_tenant_id()::text, 0))`,
  );
}

/** Grafo ricetta → sotto-ricette del tenant (tutti gli archi). */
export async function grafoRicette(tx: Tx): Promise<Map<string, string[]>> {
  const archi = await tx
    .select({ da: ricettaIngrediente.ricettaId, a: ricettaIngrediente.sottoRicettaId })
    .from(ricettaIngrediente)
    .where(isNotNull(ricettaIngrediente.sottoRicettaId));
  const grafo = new Map<string, string[]>();
  for (const { da, a } of archi) if (a) grafo.set(da, [...(grafo.get(da) ?? []), a]);
  return grafo;
}

/** Sostituisce la composizione di una ricetta (le righe nell'ordine dato). */
export async function salvaComposizione(
  tx: Tx,
  tenantId: string,
  ricettaId: string,
  righe: readonly {
    materiaPrimaId: string | null;
    sottoRicettaId: string | null;
    quantita: number;
    unita: string;
  }[],
): Promise<void> {
  await tx.delete(ricettaIngrediente).where(eq(ricettaIngrediente.ricettaId, ricettaId));
  if (righe.length > 0)
    await tx
      .insert(ricettaIngrediente)
      .values(righe.map((r, posizione) => ({ tenantId, ricettaId, posizione, ...r })));
}

/** Ricette attive che usano direttamente `ricettaId` come semilavorato. */
export function ricetteCheUsano(tx: Tx, ricettaId: string) {
  return tx
    .selectDistinct({ id: ricetta.id, nome: ricetta.nome })
    .from(ricettaIngrediente)
    .innerJoin(ricetta, eq(ricetta.id, ricettaIngrediente.ricettaId))
    .where(and(eq(ricettaIngrediente.sottoRicettaId, ricettaId), eq(ricetta.attiva, true)))
    .orderBy(asc(ricetta.nome));
}

/** Ricette raggiungibili da `ricettaId` (lei compresa), con un limite di profondità. */
export async function ricetteDellAlbero(
  tx: Tx,
  ricettaId: string,
  livelliMax: number,
): Promise<string[]> {
  const righe = await tx.execute<{ id: string }>(sql`
    with recursive albero(id, livello) as (
      select ${ricettaId}::uuid, 1
      union
      select ri.sotto_ricetta_id, a.livello + 1
        from ricetta_ingrediente ri join albero a on ri.ricetta_id = a.id
       where ri.sotto_ricetta_id is not null and a.livello < ${livelliMax}
    )
    select distinct id from albero`);
  return [...righe].map((r) => r.id);
}

/**
 * F-302/F-303: tutto il grafo delle ricette dell'azienda (ricette, composizioni, materie prime
 * con la scheda di F-301) per i calcoli di nutrizione e allergeni.
 */
export async function datiGrafoRicette(tx: Tx) {
  const ricette = await tx.select().from(ricetta).orderBy(asc(ricetta.nome));
  const righe = await tx
    .select()
    .from(ricettaIngrediente)
    .orderBy(asc(ricettaIngrediente.ricettaId), asc(ricettaIngrediente.posizione));
  const materie = await tx
    .select({ id: materiaPrima.id, nome: materiaPrima.nome, scheda: materiaPrimaScheda })
    .from(materiaPrima)
    .leftJoin(materiaPrimaScheda, eq(materiaPrimaScheda.materiaPrimaId, materiaPrima.id));
  return { ricette, righe, materie };
}
