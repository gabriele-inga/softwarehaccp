/** Modelli di documento compilati (F-166), dentro `withTenant` (RLS tenant + sede). */
import { and, desc, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { compilazioneDocumento } from './schema.js';

export type RigaCompilazione = typeof compilazioneDocumento.$inferSelect;

export async function creaCompilazione(
  tx: Tx,
  d: typeof compilazioneDocumento.$inferInsert,
): Promise<RigaCompilazione> {
  const [r] = await tx.insert(compilazioneDocumento).values(d).returning();
  if (!r) throw new Error('compilazione non inserita');
  return r;
}

export async function leggiCompilazione(tx: Tx, id: string): Promise<RigaCompilazione | null> {
  const [r] = await tx.select().from(compilazioneDocumento).where(eq(compilazioneDocumento.id, id));
  return r ?? null;
}

export async function collegaExportCompilazione(tx: Tx, id: string, exportId: string) {
  await tx.update(compilazioneDocumento).set({ exportId }).where(eq(compilazioneDocumento.id, id));
}

/** Compilazioni di un modello, dalla più recente. */
export function compilazioniDelModello(tx: Tx, modelloId: string): Promise<RigaCompilazione[]> {
  return tx
    .select()
    .from(compilazioneDocumento)
    .where(and(eq(compilazioneDocumento.modelloId, modelloId)))
    .orderBy(desc(compilazioneDocumento.compilatoIl))
    .limit(100);
}

/** F-167: documento dell'archivio in cui è finito il PDF. */
export async function collegaDocumentoCompilazione(tx: Tx, id: string, documentoId: string) {
  await tx
    .update(compilazioneDocumento)
    .set({ documentoId })
    .where(eq(compilazioneDocumento.id, id));
}

/** F-167: ultima compilazione archiviata in un documento (per ricompilarlo). */
export async function ultimaCompilazioneDelDocumento(
  tx: Tx,
  documentoId: string,
): Promise<RigaCompilazione | null> {
  const [r] = await tx
    .select()
    .from(compilazioneDocumento)
    .where(eq(compilazioneDocumento.documentoId, documentoId))
    .orderBy(desc(compilazioneDocumento.compilatoIl))
    .limit(1);
  return r ?? null;
}
