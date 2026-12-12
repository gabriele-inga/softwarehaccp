/**
 * F-307 (corsia B): registro delle stampe delle etichette di prodotto su fogli e rotoli. Righe
 * mai modificate né cancellate (GRANT solo SELECT e INSERT).
 */
import { and, desc, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { formatoStampaEtichetta, stampaEtichettaProdotto } from './schema.js';

export type RigaStampaEtichette = typeof stampaEtichettaProdotto.$inferSelect;

export async function creaStampaEtichette(
  tx: Tx,
  v: Pick<
    RigaStampaEtichette,
    | 'tenantId'
    | 'ricettaId'
    | 'formatoId'
    | 'exportId'
    | 'copie'
    | 'salta'
    | 'lotto'
    | 'parametri'
    | 'ristampaDi'
    | 'stampataDa'
  >,
): Promise<RigaStampaEtichette> {
  const [r] = await tx.insert(stampaEtichettaProdotto).values(v).returning();
  if (!r) throw new Error('stampa non registrata');
  return r;
}

const conFormato = {
  stampa: stampaEtichettaProdotto,
  formatoNome: formatoStampaEtichetta.nome,
};

/** Una stampa di un prodotto (per la ristampa), con il nome del formato. */
export async function leggiStampaEtichette(tx: Tx, ricettaId: string, id: string) {
  const [r] = await tx
    .select(conFormato)
    .from(stampaEtichettaProdotto)
    .innerJoin(
      formatoStampaEtichetta,
      eq(formatoStampaEtichetta.id, stampaEtichettaProdotto.formatoId),
    )
    .where(
      and(eq(stampaEtichettaProdotto.ricettaId, ricettaId), eq(stampaEtichettaProdotto.id, id)),
    );
  return r ?? null;
}

/** Registro delle stampe di un prodotto, dalla più recente (max 200). */
export function elencoStampeEtichette(tx: Tx, ricettaId: string) {
  return tx
    .select(conFormato)
    .from(stampaEtichettaProdotto)
    .innerJoin(
      formatoStampaEtichetta,
      eq(formatoStampaEtichetta.id, stampaEtichettaProdotto.formatoId),
    )
    .where(eq(stampaEtichettaProdotto.ricettaId, ricettaId))
    .orderBy(desc(stampaEtichettaProdotto.stampataIl))
    .limit(200);
}
