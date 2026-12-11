/** Contenitori dei rifiuti (F-224, corsia B), dentro `withTenant`. */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { contenitoreRifiuti, locale, puntoControllo } from './schema.js';

export type RigaContenitoreRifiuti = typeof contenitoreRifiuti.$inferSelect;

export async function creaContenitoreRifiuti(
  tx: Tx,
  riga: Omit<typeof contenitoreRifiuti.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaContenitoreRifiuti> {
  const [r] = await tx.insert(contenitoreRifiuti).values(riga).returning();
  if (!r) throw new Error('contenitore non creato');
  return r;
}

export async function leggiContenitoreRifiuti(
  tx: Tx,
  id: string,
  sedeId: string,
): Promise<RigaContenitoreRifiuti | null> {
  const [r] = await tx
    .select()
    .from(contenitoreRifiuti)
    .where(and(eq(contenitoreRifiuti.id, id), eq(contenitoreRifiuti.sedeId, sedeId)));
  return r ?? null;
}

export async function modificaContenitoreRifiuti(
  tx: Tx,
  id: string,
  sedeId: string,
  campi: Partial<
    Pick<
      RigaContenitoreRifiuti,
      'nome' | 'localeId' | 'tipoRifiuto' | 'deposito' | 'chiudibile' | 'note'
    >
  >,
): Promise<RigaContenitoreRifiuti | null> {
  const [r] = await tx
    .update(contenitoreRifiuti)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(contenitoreRifiuti.id, id), eq(contenitoreRifiuti.sedeId, sedeId)))
    .returning();
  return r ?? null;
}

/** Contenitori della sede con il punto collegato e il nome del locale. */
export function contenitoriRifiuti(tx: Tx, sedeId: string) {
  return tx
    .select({
      contenitore: contenitoreRifiuti,
      locale: locale.nome,
      punto: { attivo: puntoControllo.attivo, configurato: puntoControllo.configurato },
    })
    .from(contenitoreRifiuti)
    .innerJoin(puntoControllo, eq(puntoControllo.id, contenitoreRifiuti.puntoControlloId))
    .leftJoin(locale, eq(locale.id, contenitoreRifiuti.localeId))
    .where(eq(contenitoreRifiuti.sedeId, sedeId))
    .orderBy(asc(locale.nome), asc(contenitoreRifiuti.nome), asc(contenitoreRifiuti.id));
}
