/**
 * Ricette e preparazioni (F-142), dentro `withTenant`: la RLS limita preparazioni e
 * ingredienti alle sedi in ambito.
 */
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, gte, ilike, like, lt, or, sql } from 'drizzle-orm';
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
  f: {
    da?: Date | undefined;
    a?: Date | undefined;
    cerca?: string | undefined;
    id?: string;
  } = {},
) {
  const cerca = f.cerca ? `%${f.cerca.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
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
        f.id ? eq(preparazione.id, f.id) : undefined,
        f.da ? gte(preparazione.preparataIl, f.da) : undefined,
        f.a ? lt(preparazione.preparataIl, f.a) : undefined,
        cerca
          ? or(ilike(preparazione.lottoInterno, cerca), ilike(preparazione.nome, cerca))
          : undefined,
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

/** Massima profondità seguita nella catena (difesa: gli ingredienti precedono sempre). */
const PROFONDITA = 20;

export interface PreparazioneCollegata {
  id: string;
  nome: string;
  lottoInterno: string;
  preparataIl: Date;
  livello: number;
}

/**
 * F-143: preparazioni che contengono (anche attraverso altre preparazioni) un lotto ricevuto o
 * una preparazione: la catena "a valle", con il livello più vicino.
 */
export async function aValleDi(
  tx: Tx,
  origine: { lottoId: string } | { preparazioneId: string },
): Promise<PreparazioneCollegata[]> {
  const inizio =
    'lottoId' in origine
      ? sql`i.lotto_id = ${origine.lottoId}`
      : sql`i.da_preparazione_id = ${origine.preparazioneId}`;
  const righe = await tx.execute<{
    id: string;
    nome: string;
    lotto_interno: string;
    preparata_il: string | Date;
    livello: number;
  }>(sql`
    with recursive valle(id, livello) as (
      select i.preparazione_id, 1 from preparazione_ingrediente i where ${inizio}
      union
      select i.preparazione_id, v.livello + 1
        from preparazione_ingrediente i join valle v on i.da_preparazione_id = v.id
       where v.livello < ${PROFONDITA}
    )
    select p.id, p.nome, p.lotto_interno, p.preparata_il, min(v.livello)::int as livello
      from valle v join preparazione p on p.id = v.id
     group by p.id
     order by livello, p.preparata_il`);
  return [...righe].map((r) => ({
    id: r.id,
    nome: r.nome,
    lottoInterno: r.lotto_interno,
    preparataIl: new Date(r.preparata_il),
    livello: r.livello,
  }));
}

/**
 * F-143: da una preparazione, le preparazioni usate come ingrediente e tutti i lotti ricevuti
 * che contiene (con materia, scadenza e fornitore): la catena "a monte".
 */
export async function aMonteDi(tx: Tx, preparazioneId: string) {
  const righe = await tx.execute<{
    preparazione_id: string | null;
    nome: string | null;
    lotto_interno: string | null;
    preparata_il: string | Date | null;
    lotto_id: string | null;
    codice: string | null;
    materia: string | null;
    scadenza: string | null;
    fornitore_id: string | null;
    fornitore: string | null;
    livello: number;
  }>(sql`
    with recursive monte(id, livello) as (
      select ${preparazioneId}::uuid, 0
      union
      select i.da_preparazione_id, m.livello + 1
        from preparazione_ingrediente i join monte m on i.preparazione_id = m.id
       where i.da_preparazione_id is not null and m.livello < ${PROFONDITA}
    ),
    livelli as (select id, min(livello) as livello from monte group by id)
    select p.id as preparazione_id, p.nome, p.lotto_interno, p.preparata_il,
           null::uuid as lotto_id, null as codice, null as materia, null::text as scadenza,
           null::uuid as fornitore_id, null as fornitore, l.livello::int as livello
      from livelli l join preparazione p on p.id = l.id
     where l.livello > 0
    union all
    select null, null, null, null, lo.id, lo.codice, mp.nome, lo.scadenza::text, lo.fornitore_id,
           f.ragione_sociale, min(l.livello + 1)::int
      from livelli l
      join preparazione_ingrediente i on i.preparazione_id = l.id
      join lotto lo on lo.id = i.lotto_id
      join materia_prima mp on mp.id = lo.materia_prima_id
      left join fornitore f on f.id = lo.fornitore_id
     group by lo.id, mp.nome, f.ragione_sociale
     order by livello`);
  const preparazioni: PreparazioneCollegata[] = [];
  const lotti: {
    id: string;
    codice: string;
    materia: string;
    scadenza: string | null;
    fornitoreId: string | null;
    fornitore: string | null;
    livello: number;
  }[] = [];
  for (const r of righe) {
    if (r.preparazione_id)
      preparazioni.push({
        id: r.preparazione_id,
        nome: r.nome ?? '',
        lottoInterno: r.lotto_interno ?? '',
        preparataIl: new Date(r.preparata_il ?? 0),
        livello: r.livello,
      });
    else if (r.lotto_id)
      lotti.push({
        id: r.lotto_id,
        codice: r.codice ?? '',
        materia: r.materia ?? '',
        scadenza: r.scadenza,
        fornitoreId: r.fornitore_id,
        fornitore: r.fornitore,
        livello: r.livello,
      });
  }
  return { preparazioni, lotti };
}
