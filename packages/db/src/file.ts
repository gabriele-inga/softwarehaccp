/**
 * File caricati (F-012): query da usare dentro `withTenant` (la RLS limita a tenant e sedi in
 * ambito). Il contenuto sta nello storage S3: qui solo i metadati.
 */
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { file } from './schema.js';

export type RigaFile = typeof file.$inferSelect;

export interface NuovoFile {
  id: string;
  tenantId: string;
  sedeId: string | null;
  funzionalita: string;
  chiaveStorage: string;
  nomeOriginale: string;
  mime: string;
  dimensione: number;
  sha256: string;
  caricatoDa: string;
}

/** Prima fase del caricamento: la riga nasce `in_attesa` con i valori dichiarati dal client. */
export async function inserisciFileInAttesa(tx: Tx, nuovo: NuovoFile): Promise<RigaFile> {
  const [riga] = await tx.insert(file).values(nuovo).returning();
  if (!riga) throw new Error('file non inserito');
  return riga;
}

export async function leggiFile(tx: Tx, id: string): Promise<RigaFile | null> {
  const [riga] = await tx.select().from(file).where(eq(file.id, id));
  return riga ?? null;
}

/** Seconda fase: il server ha verificato il contenuto. `null` se non era più `in_attesa`. */
export async function confermaFile(tx: Tx, id: string): Promise<RigaFile | null> {
  const [riga] = await tx
    .update(file)
    .set({ stato: 'caricato', caricatoIl: sql`now()` })
    .where(and(eq(file.id, id), eq(file.stato, 'in_attesa')))
    .returning();
  return riga ?? null;
}

/** Elimina un caricamento non confermato (contenuto rifiutato o abbandonato). */
export async function eliminaFileInAttesa(tx: Tx, id: string): Promise<boolean> {
  const righe = await tx
    .delete(file)
    .where(and(eq(file.id, id), eq(file.stato, 'in_attesa')))
    .returning({ id: file.id });
  return righe.length === 1;
}

/**
 * F-131: elimina i file del tenant rimasti `in_attesa` da più di `ore` ore (mai quelli
 * `caricato`) e restituisce le chiavi dello storage da eliminare.
 */
export async function eliminaCaricamentiInAttesa(tx: Tx, ore: number): Promise<string[]> {
  const righe = await tx
    .delete(file)
    .where(
      and(
        eq(file.stato, 'in_attesa'),
        sql`${file.creatoIl} < now() - make_interval(hours => ${ore})`,
      ),
    )
    .returning({ chiave: file.chiaveStorage });
  return righe.map((r) => r.chiave);
}
