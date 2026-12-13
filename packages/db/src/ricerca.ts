/**
 * F-246: query della ricerca globale, dentro `withTenant` (RLS di tenant e sede). Ogni funzione
 * cerca un tipo di risultato con `ILIKE` e un limite; i permessi li verifica il chiamante, che
 * passa le sedi consentite per i dati di sede.
 */
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type AnyColumn } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  categoriaDocumento,
  documento,
  fornitore,
  lotto,
  materiaPrima,
  preparazione,
  ricetta,
  sede,
} from './schema.js';

/** I caratteri jolly di LIKE valgono come lettere. */
const letterale = (q: string) => q.replace(/[%_\\]/g, (c) => `\\${c}`);
/** Testo cercato come sottostringa. */
const contiene = (q: string) => `%${letterale(q)}%`;
/** Prima i risultati che iniziano con il testo cercato. */
const primaIniziali = (colonna: AnyColumn, q: string) =>
  sql`(${colonna} ILIKE ${`${letterale(q)}%`}) DESC`;

export interface VoceRicercaDb {
  id: string;
  titolo: string;
  dettaglio: string | null;
  sedeId: string | null;
}

export async function cercaFornitori(tx: Tx, q: string, limite: number): Promise<VoceRicercaDb[]> {
  const righe = await tx
    .select({ id: fornitore.id, titolo: fornitore.ragioneSociale, piva: fornitore.partitaIva })
    .from(fornitore)
    .where(
      and(
        eq(fornitore.attivo, true),
        or(ilike(fornitore.ragioneSociale, contiene(q)), ilike(fornitore.partitaIva, contiene(q))),
      ),
    )
    .orderBy(primaIniziali(fornitore.ragioneSociale, q), asc(fornitore.ragioneSociale))
    .limit(limite);
  return righe.map((r) => ({ id: r.id, titolo: r.titolo, dettaglio: r.piva, sedeId: null }));
}

export async function cercaMateriePrime(
  tx: Tx,
  q: string,
  limite: number,
): Promise<VoceRicercaDb[]> {
  const righe = await tx
    .select({ id: materiaPrima.id, titolo: materiaPrima.nome, categoria: materiaPrima.categoria })
    .from(materiaPrima)
    .where(and(eq(materiaPrima.attiva, true), ilike(materiaPrima.nome, contiene(q))))
    .orderBy(primaIniziali(materiaPrima.nome, q), asc(materiaPrima.nome))
    .limit(limite);
  return righe.map((r) => ({ id: r.id, titolo: r.titolo, dettaglio: r.categoria, sedeId: null }));
}

export async function cercaRicette(tx: Tx, q: string, limite: number): Promise<VoceRicercaDb[]> {
  const righe = await tx
    .select({ id: ricetta.id, titolo: ricetta.nome, tipo: ricetta.tipo })
    .from(ricetta)
    .where(and(eq(ricetta.attiva, true), ilike(ricetta.nome, contiene(q))))
    .orderBy(primaIniziali(ricetta.nome, q), asc(ricetta.nome))
    .limit(limite);
  return righe.map((r) => ({ id: r.id, titolo: r.titolo, dettaglio: r.tipo, sedeId: null }));
}

/** Lotti ricevuti per codice o materia prima, nelle sedi date (i più recenti prima). */
export async function cercaLotti(
  tx: Tx,
  q: string,
  sedi: readonly string[],
  limite: number,
): Promise<(VoceRicercaDb & { codice: string; sede: string })[]> {
  if (sedi.length === 0) return [];
  const righe = await tx
    .select({
      id: lotto.id,
      codice: lotto.codice,
      materia: materiaPrima.nome,
      sedeId: lotto.sedeId,
      sede: sede.nome,
    })
    .from(lotto)
    .innerJoin(materiaPrima, eq(materiaPrima.id, lotto.materiaPrimaId))
    .innerJoin(sede, eq(sede.id, lotto.sedeId))
    .where(
      and(
        inArray(lotto.sedeId, [...sedi]),
        or(ilike(lotto.codice, contiene(q)), ilike(materiaPrima.nome, contiene(q))),
      ),
    )
    .orderBy(desc(lotto.ricevutoIl))
    .limit(limite);
  return righe.map((r) => ({
    id: r.id,
    titolo: r.materia,
    dettaglio: null,
    sedeId: r.sedeId,
    codice: r.codice,
    sede: r.sede,
  }));
}

/** Preparazioni per lotto interno o nome, nelle sedi date (le più recenti prima). */
export async function cercaPreparazioni(
  tx: Tx,
  q: string,
  sedi: readonly string[],
  limite: number,
): Promise<(VoceRicercaDb & { codice: string; sede: string })[]> {
  if (sedi.length === 0) return [];
  const righe = await tx
    .select({
      id: preparazione.id,
      nome: preparazione.nome,
      codice: preparazione.lottoInterno,
      sedeId: preparazione.sedeId,
      sede: sede.nome,
    })
    .from(preparazione)
    .innerJoin(sede, eq(sede.id, preparazione.sedeId))
    .where(
      and(
        inArray(preparazione.sedeId, [...sedi]),
        or(ilike(preparazione.lottoInterno, contiene(q)), ilike(preparazione.nome, contiene(q))),
      ),
    )
    .orderBy(desc(preparazione.preparataIl))
    .limit(limite);
  return righe.map((r) => ({
    id: r.id,
    titolo: r.nome,
    dettaglio: null,
    sedeId: r.sedeId,
    codice: r.codice,
    sede: r.sede,
  }));
}

/**
 * Documenti attivi per titolo, nelle sedi date (e aziendali se `aziendali`), solo delle
 * categorie date.
 */
export async function cercaDocumenti(
  tx: Tx,
  q: string,
  f: { sedi: readonly string[]; aziendali: boolean; categorie: readonly string[] },
  limite: number,
): Promise<VoceRicercaDb[]> {
  const ambito = [
    f.aziendali ? isNull(documento.sedeId) : undefined,
    f.sedi.length > 0 ? inArray(documento.sedeId, [...f.sedi]) : undefined,
  ].filter((c) => c !== undefined);
  if (ambito.length === 0 || f.categorie.length === 0) return [];
  const righe = await tx
    .select({
      id: documento.id,
      titolo: documento.titolo,
      categoria: categoriaDocumento.nome,
      sedeId: documento.sedeId,
    })
    .from(documento)
    .innerJoin(categoriaDocumento, eq(categoriaDocumento.id, documento.categoriaId))
    .where(
      and(
        eq(documento.stato, 'attivo'),
        inArray(documento.categoriaId, [...f.categorie]),
        or(...ambito),
        ilike(documento.titolo, contiene(q)),
      ),
    )
    .orderBy(primaIniziali(documento.titolo, q), asc(documento.titolo))
    .limit(limite);
  return righe.map((r) => ({
    id: r.id,
    titolo: r.titolo,
    dettaglio: r.categoria,
    sedeId: r.sedeId,
  }));
}
