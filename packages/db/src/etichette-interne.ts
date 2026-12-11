/**
 * Etichette interne delle preparazioni (F-103, corsia B), dentro `withTenant`: la durata interna
 * è un dato aziendale per ricetta (upsert, mai cancellata); il registro delle stampe è di sede
 * (la RLS limita alle sedi in ambito), solo inserimento.
 */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  durataInterna,
  etichettaInterna,
  impostazioniEtichettaInterna,
  modelloRegistro,
  preparazione,
  registrazione,
} from './schema.js';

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
    | 'tenantId'
    | 'sedeId'
    | 'preparazioneId'
    | 'copie'
    | 'scadenza'
    | 'conservazione'
    | 'registrazioneId'
    | 'stampataDa'
  > &
    Partial<Pick<RigaEtichettaInterna, 'formatoId' | 'ristampaDi'>>,
): Promise<RigaEtichettaInterna> {
  const [r] = await tx.insert(etichettaInterna).values(v).returning();
  if (!r) throw new Error('etichetta non registrata');
  return r;
}

/** F-145: una stampa del registro della sede (per la ristampa). */
export async function leggiEtichettaInterna(
  tx: Tx,
  sedeId: string,
  id: string,
): Promise<RigaEtichettaInterna | null> {
  const [r] = await tx
    .select()
    .from(etichettaInterna)
    .where(and(eq(etichettaInterna.sedeId, sedeId), eq(etichettaInterna.id, id)));
  return r ?? null;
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

/** F-144: campi facoltativi scelti dall'azienda (`null` = nessuna impostazione: tutti). */
export async function leggiCampiEtichettaInterna(tx: Tx): Promise<string[] | null> {
  const [r] = await tx
    .select({ campi: impostazioniEtichettaInterna.campi })
    .from(impostazioniEtichettaInterna);
  return r?.campi ?? null;
}

export async function salvaCampiEtichettaInterna(
  tx: Tx,
  tenantId: string,
  campi: string[],
  aggiornatoDa: string,
): Promise<void> {
  await tx
    .insert(impostazioniEtichettaInterna)
    .values({ tenantId, campi, aggiornatoDa })
    .onConflictDoUpdate({
      target: impostazioniEtichettaInterna.tenantId,
      set: { campi, aggiornatoDa, aggiornatoIl: new Date() },
    });
}

/**
 * F-144: registrazioni «Abbattimento e bonifica» (modelli di tipo `abbattimento`, F-147) della
 * sede, nell'ultima versione (le corrette sono escluse), dalla più recente.
 */
export function registrazioniAbbattimento(
  tx: Tx,
  sedeId: string,
  f: { da?: Date; id?: string } = {},
) {
  return tx
    .select({ id: registrazione.id, valori: registrazione.valori })
    .from(registrazione)
    .innerJoin(modelloRegistro, eq(modelloRegistro.id, registrazione.modelloId))
    .where(
      and(
        eq(registrazione.sedeId, sedeId),
        eq(modelloRegistro.tipo, 'abbattimento'),
        f.da ? gte(registrazione.eseguitaIl, f.da) : undefined,
        f.id ? eq(registrazione.id, f.id) : undefined,
        sql`not exists (select 1 from registrazione c where c.sostituisce_id = ${registrazione.id})`,
      ),
    )
    .orderBy(desc(registrazione.eseguitaIl))
    .limit(50);
}
