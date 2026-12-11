/** Punti di controllo (F-028): query da usare dentro `withTenant` (RLS: tenant + sede). */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { puntoControllo } from './schema.js';

export type RigaPunto = typeof puntoControllo.$inferSelect;

export interface CampiPunto {
  nome: string;
  localeId: string | null;
  attrezzaturaId?: string | null;
  limiti: unknown;
  frequenza: unknown;
  apreNcAuto: boolean;
  gravitaNcId?: string | null;
  azioniCorrettive: string[];
  puntoCriticoCodice: string | null;
  attivo: boolean;
  configurato: boolean;
  valoriEsempio?: boolean;
  /** F-221 */
  strumentoObbligatorio?: boolean;
}

export function elencoPunti(tx: Tx, sedeId: string): Promise<RigaPunto[]> {
  return tx
    .select()
    .from(puntoControllo)
    .where(eq(puntoControllo.sedeId, sedeId))
    .orderBy(asc(puntoControllo.nome));
}

export async function leggiPunto(tx: Tx, id: string): Promise<RigaPunto | null> {
  const [r] = await tx.select().from(puntoControllo).where(eq(puntoControllo.id, id));
  return r ?? null;
}

/** F-036: punto dal token del QR (RLS: solo del tenant e delle sedi del contesto). */
export async function puntoDaQr(tx: Tx, token: string): Promise<RigaPunto | null> {
  const [r] = await tx.select().from(puntoControllo).where(eq(puntoControllo.qrToken, token));
  return r ?? null;
}

export async function creaPunto(
  tx: Tx,
  o: CampiPunto & { tenantId: string; sedeId: string; modelloId: string },
): Promise<RigaPunto> {
  const [r] = await tx.insert(puntoControllo).values(o).returning();
  if (!r) throw new Error('punto di controllo non creato');
  return r;
}

export async function modificaPunto(
  tx: Tx,
  id: string,
  sedeId: string,
  campi: Partial<CampiPunto>,
): Promise<RigaPunto | null> {
  const [r] = await tx
    .update(puntoControllo)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(puntoControllo.id, id), eq(puntoControllo.sedeId, sedeId)))
    .returning();
  return r ?? null;
}
