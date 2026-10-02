/**
 * Esportazioni PDF (F-076): richieste dell'utente e loro avanzamento, dentro `withTenant`
 * (la RLS mostra a ciascuno solo le proprie; il worker lavora nel contesto di sistema).
 */
import { and, desc, eq, inArray, lt, lte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import type { NuovoFile, RigaFile } from './file.js';
import { exportJob, file } from './schema.js';

export type RigaExport = typeof exportJob.$inferSelect;

export async function creaExport(
  tx: Tx,
  d: Pick<RigaExport, 'tenantId' | 'sedeId' | 'richiestoDa' | 'tipo' | 'parametri'>,
): Promise<RigaExport> {
  const [r] = await tx.insert(exportJob).values(d).returning();
  if (!r) throw new Error('esportazione non creata');
  return r;
}

export async function leggiExport(tx: Tx, id: string): Promise<RigaExport | null> {
  const [r] = await tx.select().from(exportJob).where(eq(exportJob.id, id));
  return r ?? null;
}

export function elencoExport(tx: Tx, limite = 50): Promise<RigaExport[]> {
  return tx.select().from(exportJob).orderBy(desc(exportJob.creatoIl)).limit(limite);
}

/** Passa a `in_corso` una richiesta ancora in coda; `null` se già presa o conclusa. */
export async function avviaExport(tx: Tx, id: string): Promise<RigaExport | null> {
  const [r] = await tx
    .update(exportJob)
    .set({ stato: 'in_corso' })
    .where(and(eq(exportJob.id, id), sql`${exportJob.stato} IN ('in_coda', 'in_corso')`))
    .returning();
  return r ?? null;
}

export async function completaExport(
  tx: Tx,
  id: string,
  d: { fileId: string; impronta: string; scadeIl: Date },
): Promise<void> {
  await tx
    .update(exportJob)
    .set({ ...d, stato: 'completato', errore: null, completatoIl: sql`now()` })
    .where(eq(exportJob.id, id));
}

export async function erroreExport(tx: Tx, id: string, errore: string): Promise<void> {
  await tx
    .update(exportJob)
    .set({ stato: 'errore', errore: errore.slice(0, 500), completatoIl: sql`now()` })
    .where(eq(exportJob.id, id));
}

/** File generato dal sistema (già verificato): nasce `caricato`. */
export async function inserisciFileGenerato(tx: Tx, nuovo: NuovoFile): Promise<RigaFile> {
  const [r] = await tx
    .insert(file)
    .values({ ...nuovo, stato: 'caricato', caricatoIl: sql`now()` })
    .returning();
  if (!r) throw new Error('file non inserito');
  return r;
}

/**
 * F-162: stacca e cancella i file delle esportazioni scadute (la richiesta resta, senza file) e
 * restituisce le chiavi dello storage da eliminare.
 */
export async function liberaExportScaduti(tx: Tx, adesso: Date): Promise<string[]> {
  const scaduti = await tx
    .select({ id: exportJob.id, fileId: file.id, chiave: file.chiaveStorage })
    .from(exportJob)
    .innerJoin(file, eq(file.id, exportJob.fileId))
    .where(and(eq(exportJob.stato, 'completato'), lte(exportJob.scadeIl, adesso)));
  if (scaduti.length === 0) return [];
  await tx
    .update(exportJob)
    .set({ fileId: null })
    .where(
      inArray(
        exportJob.id,
        scaduti.map((s) => s.id),
      ),
    );
  await tx.delete(file).where(
    inArray(
      file.id,
      scaduti.map((s) => s.fileId),
    ),
  );
  return scaduti.map((s) => s.chiave);
}

/** F-162: richieste mai concluse (worker fermo, job perso) da prima di `prima` ⇒ `errore`. */
export async function chiudiExportBloccati(tx: Tx, prima: Date): Promise<number> {
  const righe = await tx
    .update(exportJob)
    .set({ stato: 'errore', errore: 'Tempo massimo superato', completatoIl: sql`now()` })
    .where(and(sql`${exportJob.stato} IN ('in_coda', 'in_corso')`, lt(exportJob.creatoIl, prima)))
    .returning({ id: exportJob.id });
  return righe.length;
}
