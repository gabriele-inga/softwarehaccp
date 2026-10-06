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
export async function confermaFile(
  tx: Tx,
  id: string,
  /** F-100: il file va scansionato dall'antivirus (stato `in_attesa` fino all'esito). */
  o: { scansione?: boolean } = {},
): Promise<RigaFile | null> {
  const [riga] = await tx
    .update(file)
    .set({
      stato: 'caricato',
      caricatoIl: sql`now()`,
      ...(o.scansione ? { statoScansione: 'in_attesa' } : {}),
    })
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

/**
 * F-132: byte occupati dai file del tenant del contesto (caricati e in attesa), su tutte le
 * sedi. Con `blocca` serializza i caricamenti concorrenti dello stesso tenant fino al commit.
 */
export async function spazioUsatoFile(tx: Tx, blocca = false): Promise<number> {
  if (blocca) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended('spazio_file:' || app_tenant_id()::text, 0))`,
    );
  }
  const [r] = await tx.execute<{ n: string }>(sql`select spazio_file_tenant()::text as n`);
  return Number(r?.n ?? 0);
}

/** F-100: esito della scansione antivirus (solo per file caricati e ancora da scansionare). */
export async function impostaStatoScansione(
  tx: Tx,
  id: string,
  stato: 'pulito' | 'infetto' | 'errore',
): Promise<RigaFile | null> {
  const [riga] = await tx
    .update(file)
    .set({ statoScansione: stato })
    .where(and(eq(file.id, id), eq(file.stato, 'caricato'), eq(file.statoScansione, 'in_attesa')))
    .returning();
  return riga ?? null;
}
