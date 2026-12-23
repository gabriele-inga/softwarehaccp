/**
 * Sedi e locali (F-018): query da usare dentro `withTenant`. La RLS limita alle sedi
 * dell'ambito della membership (`sede_scope`); i conteggi per il limite del piano vanno fatti
 * con un contesto su tutte le sedi.
 */
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { locale, sede } from './schema.js';

export type RigaSede = typeof sede.$inferSelect;
export type RigaLocale = typeof locale.$inferSelect;

export interface CampiSede {
  nome: string;
  indirizzo: string | null;
  comune: string | null;
  provincia: string | null;
  cap: string | null;
  numeroRegistrazione: string | null;
  telefono: string | null;
  sogliaTardivaMinuti: number | null;
  finestraCorrezioneMinuti: number | null;
  giorniIspezione: number | null;
}

export function elencoSedi(tx: Tx, conArchiviate = false): Promise<RigaSede[]> {
  return tx
    .select()
    .from(sede)
    .where(conArchiviate ? undefined : isNull(sede.archiviataIl))
    .orderBy(asc(sede.nome));
}

export async function leggiSede(tx: Tx, id: string): Promise<RigaSede | null> {
  const [r] = await tx.select().from(sede).where(eq(sede.id, id));
  return r ?? null;
}

/** Sedi non archiviate visibili nel contesto (per il limite del piano: contesto su tutte). */
export async function contaSediAttive(tx: Tx): Promise<number> {
  const [r] = await tx.select({ n: count() }).from(sede).where(isNull(sede.archiviataIl));
  return r?.n ?? 0;
}

export async function creaSede(tx: Tx, tenantId: string, campi: CampiSede): Promise<RigaSede> {
  const [r] = await tx
    .insert(sede)
    .values({ tenantId, ...campi })
    .returning();
  if (!r) throw new Error('sede non creata');
  return r;
}

export async function modificaSede(
  tx: Tx,
  id: string,
  campi: Partial<CampiSede> & { archiviataIl?: Date | null },
): Promise<{ prima: RigaSede; dopo: RigaSede } | null> {
  const prima = await leggiSede(tx, id);
  if (!prima) return null;
  const [dopo] = await tx
    .update(sede)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(sede.id, id))
    .returning();
  return dopo ? { prima, dopo } : null;
}

export function elencoLocali(tx: Tx, sedeId: string, conArchiviati = false): Promise<RigaLocale[]> {
  return tx
    .select()
    .from(locale)
    .where(and(eq(locale.sedeId, sedeId), conArchiviati ? undefined : isNull(locale.archiviatoIl)))
    .orderBy(asc(locale.ordine), asc(locale.nome));
}

export async function leggiLocale(tx: Tx, id: string): Promise<RigaLocale | null> {
  const [r] = await tx.select().from(locale).where(eq(locale.id, id));
  return r ?? null;
}

/**
 * F-411 (collaudo B-32): serializza fino a fine transazione la scelta del nome dei locali della
 * sede, così il controllo dei doppioni (nell'api) non lascia passare due nomi «uguali» insieme.
 */
export async function bloccaNomiLocali(tx: Tx, sedeId: string): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('locale_nome:' || app_tenant_id()::text || ':' || ${sedeId}, 0))`,
  );
}

/** Nuovo locale in fondo all'elenco della sede. */
export async function creaLocale(
  tx: Tx,
  tenantId: string,
  sedeId: string,
  nome: string,
): Promise<RigaLocale> {
  const [ultimo] = await tx
    .select({ max: sql<number>`coalesce(max(${locale.ordine}), -1)::int` })
    .from(locale)
    .where(eq(locale.sedeId, sedeId));
  const [r] = await tx
    .insert(locale)
    .values({ tenantId, sedeId, nome, ordine: (ultimo?.max ?? -1) + 1 })
    .returning();
  if (!r) throw new Error('locale non creato');
  return r;
}

export async function modificaLocale(
  tx: Tx,
  id: string,
  campi: { nome?: string; archiviatoIl?: Date | null },
): Promise<{ prima: RigaLocale; dopo: RigaLocale } | null> {
  const prima = await leggiLocale(tx, id);
  if (!prima) return null;
  const [dopo] = await tx
    .update(locale)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(locale.id, id))
    .returning();
  return dopo ? { prima, dopo } : null;
}

/**
 * Nuovo ordine dei locali di una sede: `ids` deve contenere esattamente i locali non archiviati
 * della sede. `false` se l'elenco non corrisponde.
 */
export async function riordinaLocali(tx: Tx, sedeId: string, ids: string[]): Promise<boolean> {
  const attuali = await elencoLocali(tx, sedeId);
  const insieme = new Set(ids);
  if (insieme.size !== ids.length || attuali.length !== ids.length) return false;
  if (!attuali.every((l) => insieme.has(l.id))) return false;
  for (const [i, id] of ids.entries()) {
    await tx
      .update(locale)
      .set({ ordine: i, aggiornatoIl: sql`now()` })
      .where(and(eq(locale.id, id), eq(locale.sedeId, sedeId)));
  }
  return true;
}

/** F-042: imposta (o toglie) la planimetria del controllo infestanti; restituisce la precedente. */
export async function impostaPlanimetriaInfestanti(
  tx: Tx,
  sedeId: string,
  fileId: string | null,
): Promise<{ prima: string | null } | null> {
  const prima = await leggiSede(tx, sedeId);
  if (!prima) return null;
  await tx
    .update(sede)
    .set({ planimetriaInfestantiFileId: fileId, aggiornatoIl: sql`now()` })
    .where(eq(sede.id, sedeId));
  return { prima: prima.planimetriaInfestantiFileId };
}
