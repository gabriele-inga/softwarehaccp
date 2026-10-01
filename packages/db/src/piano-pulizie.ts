/** Piano pulizie (F-041): voci di sede collegate a un punto di controllo, dentro `withTenant`. */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { locale, puntoControllo, vocePianoPulizie } from './schema.js';

export type RigaVocePulizie = typeof vocePianoPulizie.$inferSelect;

export async function creaVocePulizie(
  tx: Tx,
  riga: Omit<typeof vocePianoPulizie.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaVocePulizie> {
  const [r] = await tx.insert(vocePianoPulizie).values(riga).returning();
  if (!r) throw new Error('voce non creata');
  return r;
}

export async function leggiVocePulizie(
  tx: Tx,
  id: string,
  sedeId: string,
): Promise<RigaVocePulizie | null> {
  const [r] = await tx
    .select()
    .from(vocePianoPulizie)
    .where(and(eq(vocePianoPulizie.id, id), eq(vocePianoPulizie.sedeId, sedeId)));
  return r ?? null;
}

/** F-155: aggiorna i campi descrittivi della voce (il punto collegato si aggiorna a parte). */
export async function modificaVocePulizie(
  tx: Tx,
  id: string,
  sedeId: string,
  campi: Partial<Pick<RigaVocePulizie, 'superficie' | 'localeId' | 'prodotto' | 'metodo'>>,
): Promise<RigaVocePulizie | null> {
  const [r] = await tx
    .update(vocePianoPulizie)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(vocePianoPulizie.id, id), eq(vocePianoPulizie.sedeId, sedeId)))
    .returning();
  return r ?? null;
}

/** Voci della sede con il punto collegato e il nome del locale, per locale e superficie. */
export function vociPianoPulizie(tx: Tx, sedeId: string) {
  return tx
    .select({
      voce: vocePianoPulizie,
      locale: locale.nome,
      punto: {
        nome: puntoControllo.nome,
        attivo: puntoControllo.attivo,
        configurato: puntoControllo.configurato,
        frequenza: puntoControllo.frequenza,
      },
    })
    .from(vocePianoPulizie)
    .innerJoin(puntoControllo, eq(puntoControllo.id, vocePianoPulizie.puntoControlloId))
    .leftJoin(locale, eq(locale.id, vocePianoPulizie.localeId))
    .where(eq(vocePianoPulizie.sedeId, sedeId))
    .orderBy(asc(locale.nome), asc(vocePianoPulizie.superficie));
}
