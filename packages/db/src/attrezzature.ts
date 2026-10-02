/** Attrezzature di sede (F-047), dentro `withTenant`: elenco, scheda, QR, modifica. */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { attrezzatura, puntoControllo } from './schema.js';

export type RigaAttrezzatura = typeof attrezzatura.$inferSelect;
export type CampiAttrezzatura = Pick<
  RigaAttrezzatura,
  'localeId' | 'nome' | 'tipo' | 'marcaModello' | 'matricola'
>;

export function elencoAttrezzature(tx: Tx, sedeId: string): Promise<RigaAttrezzatura[]> {
  return tx
    .select()
    .from(attrezzatura)
    .where(eq(attrezzatura.sedeId, sedeId))
    .orderBy(asc(attrezzatura.nome));
}

export async function leggiAttrezzatura(
  tx: Tx,
  id: string,
  sedeId: string,
): Promise<RigaAttrezzatura | null> {
  const [r] = await tx
    .select()
    .from(attrezzatura)
    .where(and(eq(attrezzatura.id, id), eq(attrezzatura.sedeId, sedeId)));
  return r ?? null;
}

export async function attrezzaturaDaQr(tx: Tx, token: string): Promise<RigaAttrezzatura | null> {
  const [r] = await tx.select().from(attrezzatura).where(eq(attrezzatura.qrToken, token));
  return r ?? null;
}

export async function creaAttrezzatura(
  tx: Tx,
  riga: CampiAttrezzatura & { tenantId: string; sedeId: string },
): Promise<RigaAttrezzatura> {
  const [r] = await tx.insert(attrezzatura).values(riga).returning();
  if (!r) throw new Error('attrezzatura non creata');
  return r;
}

export async function modificaAttrezzatura(
  tx: Tx,
  id: string,
  sedeId: string,
  campi: Partial<CampiAttrezzatura & { attiva: boolean }>,
): Promise<RigaAttrezzatura | null> {
  const [r] = await tx
    .update(attrezzatura)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(attrezzatura.id, id), eq(attrezzatura.sedeId, sedeId)))
    .returning();
  return r ?? null;
}

/** Punti di controllo collegati all'attrezzatura. */
export function puntiDiAttrezzatura(tx: Tx, attrezzaturaId: string) {
  return tx
    .select({ id: puntoControllo.id, nome: puntoControllo.nome, attivo: puntoControllo.attivo })
    .from(puntoControllo)
    .where(eq(puntoControllo.attrezzaturaId, attrezzaturaId))
    .orderBy(asc(puntoControllo.nome));
}
