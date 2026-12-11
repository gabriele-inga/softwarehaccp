/**
 * Formati di stampa delle etichette (F-145, corsia B), dentro `withTenant`: dato aziendale senza
 * sede, mai cancellato (si disattiva).
 */
import { and, asc, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { formatoStampaEtichetta } from './schema.js';

export type RigaFormatoStampa = typeof formatoStampaEtichetta.$inferSelect;
type CampiFormato = Omit<
  typeof formatoStampaEtichetta.$inferInsert,
  'id' | 'tenantId' | 'creatoIl' | 'aggiornatoIl'
>;

export function elencoFormatiStampa(tx: Tx, tutti = false): Promise<RigaFormatoStampa[]> {
  return tx
    .select()
    .from(formatoStampaEtichetta)
    .where(tutti ? undefined : eq(formatoStampaEtichetta.attivo, true))
    .orderBy(asc(formatoStampaEtichetta.nome));
}

export async function leggiFormatoStampa(
  tx: Tx,
  id: string,
  f: { soloAttivo?: boolean } = {},
): Promise<RigaFormatoStampa | null> {
  const [r] = await tx
    .select()
    .from(formatoStampaEtichetta)
    .where(
      and(
        eq(formatoStampaEtichetta.id, id),
        f.soloAttivo ? eq(formatoStampaEtichetta.attivo, true) : undefined,
      ),
    );
  return r ?? null;
}

/** `null` se il nome è già usato nell'azienda. */
export async function creaFormatoStampa(
  tx: Tx,
  tenantId: string,
  campi: CampiFormato,
): Promise<RigaFormatoStampa | null> {
  const [r] = await tx
    .insert(formatoStampaEtichetta)
    .values({ tenantId, ...campi })
    .onConflictDoNothing({
      target: [formatoStampaEtichetta.tenantId, formatoStampaEtichetta.nome],
    })
    .returning();
  return r ?? null;
}

export async function modificaFormatoStampa(
  tx: Tx,
  id: string,
  campi: Partial<CampiFormato>,
): Promise<RigaFormatoStampa | null> {
  const [r] = await tx
    .update(formatoStampaEtichetta)
    .set({ ...campi, aggiornatoIl: new Date() })
    .where(eq(formatoStampaEtichetta.id, id))
    .returning();
  return r ?? null;
}
