/**
 * Etichette interne delle preparazioni (F-103, corsia B), dentro `withTenant`: la durata interna
 * è un dato aziendale per ricetta (upsert, mai cancellata); il registro delle stampe è di sede
 * (la RLS limita alle sedi in ambito), solo inserimento.
 */
import { and, desc, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { durataInterna, etichettaInterna, preparazione } from './schema.js';

export type RigaDurataInterna = typeof durataInterna.$inferSelect;
export type RigaEtichettaInterna = typeof etichettaInterna.$inferSelect;

export async function leggiDurataInterna(
  tx: Tx,
  ricettaId: string,
): Promise<RigaDurataInterna | null> {
  const [r] = await tx.select().from(durataInterna).where(eq(durataInterna.ricettaId, ricettaId));
  return r ?? null;
}

export async function salvaDurataInterna(
  tx: Tx,
  tenantId: string,
  ricettaId: string,
  campi: { giorni: number | null; conservazione: string | null; aggiornatoDa: string },
): Promise<RigaDurataInterna> {
  const [r] = await tx
    .insert(durataInterna)
    .values({ tenantId, ricettaId, ...campi })
    .onConflictDoUpdate({
      target: [durataInterna.tenantId, durataInterna.ricettaId],
      set: { ...campi, aggiornatoIl: new Date() },
    })
    .returning();
  if (!r) throw new Error('durata non salvata');
  return r;
}

export async function creaEtichettaInterna(
  tx: Tx,
  v: Pick<
    RigaEtichettaInterna,
    'tenantId' | 'sedeId' | 'preparazioneId' | 'copie' | 'scadenza' | 'conservazione' | 'stampataDa'
  >,
): Promise<RigaEtichettaInterna> {
  const [r] = await tx.insert(etichettaInterna).values(v).returning();
  if (!r) throw new Error('etichetta non registrata');
  return r;
}

/** Registro delle stampe della sede (più recenti prima), con la preparazione. */
export function elencoEtichetteInterne(
  tx: Tx,
  sedeId: string,
  f: { preparazioneId?: string | undefined } = {},
) {
  return tx
    .select({
      etichetta: etichettaInterna,
      nome: preparazione.nome,
      lottoInterno: preparazione.lottoInterno,
      preparataIl: preparazione.preparataIl,
    })
    .from(etichettaInterna)
    .innerJoin(preparazione, eq(preparazione.id, etichettaInterna.preparazioneId))
    .where(
      and(
        eq(etichettaInterna.sedeId, sedeId),
        f.preparazioneId ? eq(etichettaInterna.preparazioneId, f.preparazioneId) : undefined,
      ),
    )
    .orderBy(desc(etichettaInterna.stampataIl))
    .limit(200);
}
