/** Archivio documenti (F-055): query dentro `withTenant` (RLS tenant + sede, aziendali visibili a tutti). */
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import { categoriaDocumento, documento, documentoVersione, file } from './schema.js';

export type RigaCategoria = typeof categoriaDocumento.$inferSelect;
export type RigaDocumento = typeof documento.$inferSelect;
export type RigaVersioneDocumento = typeof documentoVersione.$inferSelect & { nomeFile: string };

export function elencoCategorie(tx: Tx): Promise<RigaCategoria[]> {
  return tx.select().from(categoriaDocumento).orderBy(asc(categoriaDocumento.nome));
}

export async function leggiCategoria(tx: Tx, id: string): Promise<RigaCategoria | null> {
  const [r] = await tx.select().from(categoriaDocumento).where(eq(categoriaDocumento.id, id));
  return r ?? null;
}

export async function creaCategoria(
  tx: Tx,
  riga: Omit<typeof categoriaDocumento.$inferInsert, 'id'>,
): Promise<RigaCategoria> {
  const [r] = await tx.insert(categoriaDocumento).values(riga).returning();
  if (!r) throw new Error('categoria non creata');
  return r;
}

export async function modificaCategoria(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaCategoria,
      'nome' | 'richiedeApprovazione' | 'preavvisoScadenzaGiorni' | 'visibileDipendenti' | 'attiva'
    >
  >,
): Promise<RigaCategoria | null> {
  const [r] = await tx
    .update(categoriaDocumento)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(categoriaDocumento.id, id))
    .returning();
  return r ?? null;
}

export interface FiltriDocumentiDb {
  q?: string | undefined;
  categoriaId?: string | undefined;
  /** `aziendali` = solo senza sede; un id = quella sede più gli aziendali. */
  sede?: string | undefined;
  archiviati?: boolean | undefined;
  soloCategorie?: readonly string[] | undefined;
  /** F-232: solo i documenti di questo fornitore. */
  fornitoreId?: string | undefined;
}

export function elencoDocumenti(tx: Tx, f: FiltriDocumentiDb): Promise<RigaDocumento[]> {
  const cond: (SQL | undefined)[] = [
    f.archiviati ? undefined : eq(documento.stato, 'attivo'),
    f.q ? ilike(documento.titolo, `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`) : undefined,
    f.categoriaId ? eq(documento.categoriaId, f.categoriaId) : undefined,
    // F-232: documenti di un fornitore.
    f.fornitoreId ? eq(documento.fornitoreId, f.fornitoreId) : undefined,
    f.sede === 'aziendali'
      ? isNull(documento.sedeId)
      : f.sede
        ? or(isNull(documento.sedeId), eq(documento.sedeId, f.sede))
        : undefined,
    f.soloCategorie
      ? f.soloCategorie.length > 0
        ? inArray(documento.categoriaId, [...f.soloCategorie])
        : sql`false`
      : undefined,
  ];
  return tx
    .select()
    .from(documento)
    .where(and(...cond))
    .orderBy(asc(documento.titolo))
    .limit(500);
}

export async function leggiDocumento(tx: Tx, id: string): Promise<RigaDocumento | null> {
  const [r] = await tx.select().from(documento).where(eq(documento.id, id));
  return r ?? null;
}

export async function creaDocumento(
  tx: Tx,
  riga: Omit<typeof documento.$inferInsert, 'id'> & { id?: string },
): Promise<RigaDocumento> {
  const [r] = await tx.insert(documento).values(riga).returning();
  if (!r) throw new Error('documento non creato');
  return r;
}

export async function modificaDocumento(
  tx: Tx,
  id: string,
  campi: Partial<Omit<RigaDocumento, 'id' | 'tenantId' | 'creatoIl' | 'creatoDa'>>,
): Promise<RigaDocumento | null> {
  const [r] = await tx
    .update(documento)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(documento.id, id))
    .returning();
  return r ?? null;
}

/** Nuova versione con numero progressivo (lock del documento per non duplicare il numero). */
export async function aggiungiVersione(
  tx: Tx,
  riga: Omit<typeof documentoVersione.$inferInsert, 'id' | 'numero' | 'caricataIl'> & {
    id?: string;
  },
): Promise<typeof documentoVersione.$inferSelect> {
  await tx.execute(
    sql`select 1 from ${documento} where ${documento.id} = ${riga.documentoId} for update`,
  );
  const [n] = await tx
    .select({ max: sql<number>`coalesce(max(${documentoVersione.numero}), 0)::int` })
    .from(documentoVersione)
    .where(eq(documentoVersione.documentoId, riga.documentoId));
  const [r] = await tx
    .insert(documentoVersione)
    .values({ ...riga, numero: (n?.max ?? 0) + 1 })
    .returning();
  if (!r) throw new Error('versione non creata');
  return r;
}

export async function versioniDocumento(
  tx: Tx,
  documentoId: string,
): Promise<RigaVersioneDocumento[]> {
  const righe = await tx
    .select({ v: documentoVersione, nomeFile: file.nomeOriginale })
    .from(documentoVersione)
    .innerJoin(file, eq(file.id, documentoVersione.fileId))
    .where(eq(documentoVersione.documentoId, documentoId))
    .orderBy(desc(documentoVersione.numero));
  return righe.map((r) => ({ ...r.v, nomeFile: r.nomeFile }));
}

/** F-058: una versione (con il nome del file), `null` se non visibile. */
export async function leggiVersioneDocumento(
  tx: Tx,
  id: string,
): Promise<(RigaVersioneDocumento & { sha256: string }) | null> {
  const [r] = await tx
    .select({ v: documentoVersione, nomeFile: file.nomeOriginale, sha256: file.sha256 })
    .from(documentoVersione)
    .innerJoin(file, eq(file.id, documentoVersione.fileId))
    .where(eq(documentoVersione.id, id));
  return r ? { ...r.v, nomeFile: r.nomeFile, sha256: r.sha256 } : null;
}

/** F-058: esito dell'approvazione (solo da `bozza`: `null` se la versione non è più in bozza). */
export async function esitoVersioneDocumento(
  tx: Tx,
  id: string,
  campi: Pick<
    typeof documentoVersione.$inferInsert,
    'stato' | 'approvataDa' | 'approvataIl' | 'notaRifiuto' | 'firmaId'
  >,
): Promise<typeof documentoVersione.$inferSelect | null> {
  const [r] = await tx
    .update(documentoVersione)
    .set(campi)
    .where(and(eq(documentoVersione.id, id), eq(documentoVersione.stato, 'bozza')))
    .returning();
  return r ?? null;
}
