/**
 * Qualifica fornitori (F-232): configurazione, catalogo dei criteri, storico delle valutazioni,
 * documenti e NC del fornitore. Query dentro `withTenant` (RLS del tenant; le NC hanno anche la
 * policy di sede, quindi chi ha un ambito limitato vede solo quelle delle sue sedi).
 */
import { and, asc, desc, eq, gt, isNotNull, lte, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  categoriaDocumento,
  criterioQualifica,
  documento,
  fornitore,
  nonConformita,
  qualificaFornitoriConfig,
  registrazione,
  valutazioneFornitore,
} from './schema.js';
import type { ScadenzaDaValutare } from './scadenze.js';

export type RigaConfigQualifica = typeof qualificaFornitoriConfig.$inferSelect;
export type RigaCriterioQualifica = typeof criterioQualifica.$inferSelect;
export type RigaValutazioneFornitore = typeof valutazioneFornitore.$inferSelect;

export async function leggiConfigQualifica(tx: Tx): Promise<RigaConfigQualifica | null> {
  const [r] = await tx.select().from(qualificaFornitoriConfig).limit(1);
  return r ?? null;
}

/** Crea o aggiorna la configurazione del tenant (una riga). */
export async function salvaConfigQualifica(
  tx: Tx,
  tenantId: string,
  set: Partial<Omit<typeof qualificaFornitoriConfig.$inferInsert, 'tenantId' | 'aggiornatoIl'>>,
): Promise<RigaConfigQualifica> {
  const [r] = await tx
    .insert(qualificaFornitoriConfig)
    .values({ tenantId, ...set })
    .onConflictDoUpdate({
      target: qualificaFornitoriConfig.tenantId,
      set: { ...set, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('configurazione non salvata');
  return r;
}

/** Criteri con il nome della categoria documento richiesta. */
export function elencoCriteriQualifica(
  tx: Tx,
): Promise<{ criterio: RigaCriterioQualifica; categoria: string | null }[]> {
  return tx
    .select({ criterio: criterioQualifica, categoria: categoriaDocumento.nome })
    .from(criterioQualifica)
    .leftJoin(categoriaDocumento, eq(categoriaDocumento.id, criterioQualifica.categoriaDocumentoId))
    .orderBy(asc(criterioQualifica.ordine), asc(criterioQualifica.creatoIl))
    .limit(500);
}

export async function leggiCriterioQualifica(
  tx: Tx,
  id: string,
): Promise<RigaCriterioQualifica | null> {
  const [r] = await tx.select().from(criterioQualifica).where(eq(criterioQualifica.id, id));
  return r ?? null;
}

export async function creaCriterioQualifica(
  tx: Tx,
  riga: Omit<typeof criterioQualifica.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaCriterioQualifica> {
  const [r] = await tx.insert(criterioQualifica).values(riga).returning();
  if (!r) throw new Error('criterio non creato');
  return r;
}

export async function modificaCriterioQualifica(
  tx: Tx,
  id: string,
  set: Partial<Omit<typeof criterioQualifica.$inferInsert, 'id' | 'tenantId' | 'creatoIl'>>,
): Promise<RigaCriterioQualifica | null> {
  const [r] = await tx
    .update(criterioQualifica)
    .set({ ...set, aggiornatoIl: sql`now()` })
    .where(eq(criterioQualifica.id, id))
    .returning();
  return r ?? null;
}

/** Storico delle valutazioni del fornitore, dalla più recente. */
export function valutazioniFornitore(
  tx: Tx,
  fornitoreId: string,
): Promise<RigaValutazioneFornitore[]> {
  return tx
    .select()
    .from(valutazioneFornitore)
    .where(eq(valutazioneFornitore.fornitoreId, fornitoreId))
    .orderBy(desc(valutazioneFornitore.valutatoIl))
    .limit(500);
}

export async function creaValutazioneFornitore(
  tx: Tx,
  riga: Omit<typeof valutazioneFornitore.$inferInsert, 'id' | 'valutatoIl'>,
): Promise<RigaValutazioneFornitore> {
  const [r] = await tx.insert(valutazioneFornitore).values(riga).returning();
  if (!r) throw new Error('valutazione non creata');
  return r;
}

/**
 * NC nate da registrazioni che indicano il fornitore in un campo `fornitore` (es. ricevimento
 * merci), dalla più recente. `dal`: solo quelle rilevate dopo quell'istante.
 */
export function ncDelFornitore(
  tx: Tx,
  fornitoreId: string,
  dal?: Date | null,
): Promise<(typeof nonConformita.$inferSelect)[]> {
  const cond: (SQL | undefined)[] = [
    sql`jsonb_path_exists(${registrazione.valori}, '$.* ? (@.id == $id)', jsonb_build_object('id', ${fornitoreId}::text))`,
    dal ? gt(nonConformita.rilevataIl, dal) : undefined,
  ];
  return tx
    .select({ nc: nonConformita })
    .from(nonConformita)
    .innerJoin(registrazione, eq(registrazione.id, nonConformita.registrazioneId))
    .where(and(...cond))
    .orderBy(desc(nonConformita.rilevataIl))
    .limit(500)
    .then((r) => r.map((x) => x.nc));
}

/** Documenti attivi dei fornitori (tutti o uno) con categoria e preavviso della categoria. */
export function documentiDeiFornitori(
  tx: Tx,
  fornitoreId?: string,
): Promise<
  {
    id: string;
    fornitoreId: string;
    titolo: string;
    categoriaId: string;
    categoria: string;
    scadenza: string | null;
    preavvisoGiorni: number | null;
  }[]
> {
  return tx
    .select({
      id: documento.id,
      fornitoreId: sql<string>`${documento.fornitoreId}`,
      titolo: documento.titolo,
      categoriaId: documento.categoriaId,
      categoria: categoriaDocumento.nome,
      scadenza: documento.scadenza,
      preavvisoGiorni: categoriaDocumento.preavvisoScadenzaGiorni,
    })
    .from(documento)
    .innerJoin(categoriaDocumento, eq(categoriaDocumento.id, documento.categoriaId))
    .where(
      and(
        eq(documento.stato, 'attivo'),
        fornitoreId ? eq(documento.fornitoreId, fornitoreId) : isNotNull(documento.fornitoreId),
      ),
    )
    .orderBy(asc(documento.titolo))
    .limit(2000);
}

/** Fornitori attivi con la prossima rivalutazione entro `entro` (avvisi di scadenza, F-070). */
export async function rivalutazioniInScadenza(
  tx: Tx,
  entro: string,
): Promise<ScadenzaDaValutare[]> {
  const config = await leggiConfigQualifica(tx);
  if (!config?.attiva) return [];
  const righe = await tx
    .select({
      id: fornitore.id,
      nome: fornitore.ragioneSociale,
      scadenza: fornitore.prossimaRivalutazioneIl,
    })
    .from(fornitore)
    .where(
      and(
        eq(fornitore.attivo, true),
        isNotNull(fornitore.prossimaRivalutazioneIl),
        lte(fornitore.prossimaRivalutazioneIl, entro),
      ),
    );
  return righe.map((r) => ({
    ...r,
    sedeId: null,
    scadenza: r.scadenza ?? '',
    preavvisoGiorni: config.preavvisoRivalutazioneGiorni,
  }));
}
