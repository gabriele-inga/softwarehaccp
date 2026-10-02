/** Attestati di formazione (F-059), dentro `withTenant`. */
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { attestatoFormazione } from './schema.js';

export type RigaAttestato = typeof attestatoFormazione.$inferSelect;
export type CampiAttestato = Pick<
  RigaAttestato,
  'addettoId' | 'tipo' | 'ente' | 'rilasciatoIl' | 'scadeIl' | 'preavvisoGiorni' | 'fileId'
>;

/** Attestati degli addetti indicati (tutti se `addetti` manca), per scadenza. */
export function elencoAttestati(
  tx: Tx,
  f: { addetti?: readonly string[]; soloAttivi?: boolean } = {},
): Promise<RigaAttestato[]> {
  if (f.addetti?.length === 0) return Promise.resolve([]);
  return tx
    .select()
    .from(attestatoFormazione)
    .where(
      and(
        f.addetti ? inArray(attestatoFormazione.addettoId, [...f.addetti]) : undefined,
        f.soloAttivi ? eq(attestatoFormazione.attivo, true) : undefined,
      ),
    )
    .orderBy(asc(attestatoFormazione.scadeIl), asc(attestatoFormazione.tipo));
}

export async function leggiAttestato(tx: Tx, id: string): Promise<RigaAttestato | null> {
  const [r] = await tx.select().from(attestatoFormazione).where(eq(attestatoFormazione.id, id));
  return r ?? null;
}

export async function creaAttestato(
  tx: Tx,
  riga: CampiAttestato & { tenantId: string },
): Promise<RigaAttestato> {
  const [r] = await tx.insert(attestatoFormazione).values(riga).returning();
  if (!r) throw new Error('attestato non creato');
  return r;
}

export async function modificaAttestato(
  tx: Tx,
  id: string,
  campi: Partial<Omit<CampiAttestato, 'addettoId'> & { attivo: boolean }>,
): Promise<RigaAttestato | null> {
  const [r] = await tx
    .update(attestatoFormazione)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(attestatoFormazione.id, id))
    .returning();
  return r ?? null;
}

/** F-158: attestato a cui appartiene il file (se c'è). */
export async function attestatoDiFile(tx: Tx, fileId: string): Promise<RigaAttestato | null> {
  const [r] = await tx
    .select()
    .from(attestatoFormazione)
    .where(eq(attestatoFormazione.fileId, fileId))
    .limit(1);
  return r ?? null;
}
