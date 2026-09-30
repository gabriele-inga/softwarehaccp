/** Piano pulizie (F-041): voci di sede collegate a un punto di controllo, dentro `withTenant`. */
import { asc, eq } from 'drizzle-orm';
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
