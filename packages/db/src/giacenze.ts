/**
 * Giacenze etichettate (F-146, corsia B), dentro `withTenant`: una per preparazione, di sede
 * (la RLS limita alle sedi in ambito). Si apre o si riapre alla stampa dell'etichetta interna,
 * si chiude con «consumata» o «eliminata»; mai cancellata. L'anticipo degli avvisi è un dato
 * aziendale (upsert).
 */
import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { giacenzaEtichettata, impostazioniGiacenze, preparazione } from './schema.js';

export type RigaGiacenza = typeof giacenzaEtichettata.$inferSelect;

/** Alla stampa di un'etichetta interna: la giacenza prende la nuova scadenza e torna aperta. */
export async function registraGiacenza(
  tx: Tx,
  v: Pick<RigaGiacenza, 'tenantId' | 'sedeId' | 'preparazioneId' | 'scadenza' | 'conservazione'>,
): Promise<RigaGiacenza> {
  const [r] = await tx
    .insert(giacenzaEtichettata)
    .values(v)
    .onConflictDoUpdate({
      target: [giacenzaEtichettata.tenantId, giacenzaEtichettata.preparazioneId],
      set: {
        scadenza: v.scadenza,
        conservazione: v.conservazione,
        stato: 'in_giacenza',
        nota: null,
        chiusaDa: null,
        chiusaIl: null,
        aggiornataIl: new Date(),
      },
    })
    .returning();
  if (!r) throw new Error('giacenza non registrata');
  return r;
}

const colonne = {
  giacenza: giacenzaEtichettata,
  nome: preparazione.nome,
  lottoInterno: preparazione.lottoInterno,
  preparataIl: preparazione.preparataIl,
};

/**
 * Giacenze della sede: aperte dalla scadenza più vicina (senza scadenza in fondo), oppure
 * chiuse dalla più recente.
 */
export function elencoGiacenze(tx: Tx, sedeId: string, f: { aperte: boolean }) {
  return tx
    .select(colonne)
    .from(giacenzaEtichettata)
    .innerJoin(preparazione, eq(preparazione.id, giacenzaEtichettata.preparazioneId))
    .where(
      and(
        eq(giacenzaEtichettata.sedeId, sedeId),
        f.aperte
          ? eq(giacenzaEtichettata.stato, 'in_giacenza')
          : sql`${giacenzaEtichettata.stato} <> 'in_giacenza'`,
      ),
    )
    .orderBy(
      ...(f.aperte
        ? [sql`${giacenzaEtichettata.scadenza} asc nulls last`, asc(preparazione.preparataIl)]
        : [desc(giacenzaEtichettata.chiusaIl)]),
    )
    .limit(500);
}

export type RigaElencoGiacenze = Awaited<ReturnType<typeof elencoGiacenze>>[number];

export async function leggiGiacenza(
  tx: Tx,
  sedeId: string,
  id: string,
): Promise<RigaElencoGiacenze | null> {
  const [r] = await tx
    .select(colonne)
    .from(giacenzaEtichettata)
    .innerJoin(preparazione, eq(preparazione.id, giacenzaEtichettata.preparazioneId))
    .where(and(eq(giacenzaEtichettata.sedeId, sedeId), eq(giacenzaEtichettata.id, id)));
  return r ?? null;
}

/** Chiude una giacenza aperta; `null` se era già chiusa (nessuna modifica). */
export async function chiudiGiacenza(
  tx: Tx,
  id: string,
  v: { stato: 'consumata' | 'eliminata'; nota: string | null; chiusaDa: string },
): Promise<RigaGiacenza | null> {
  const [r] = await tx
    .update(giacenzaEtichettata)
    .set({ ...v, chiusaIl: new Date(), aggiornataIl: new Date() })
    .where(and(eq(giacenzaEtichettata.id, id), eq(giacenzaEtichettata.stato, 'in_giacenza')))
    .returning();
  return r ?? null;
}

/** Anticipo dell'avviso «in scadenza» (null = nessuno: si avvisa solo lo scaduto). */
export async function leggiPreavvisoGiacenze(tx: Tx): Promise<number | null> {
  const [r] = await tx
    .select({ giorni: impostazioniGiacenze.preavvisoGiorni })
    .from(impostazioniGiacenze);
  return r?.giorni ?? null;
}

export async function salvaPreavvisoGiacenze(
  tx: Tx,
  tenantId: string,
  preavvisoGiorni: number | null,
  aggiornatoDa: string,
): Promise<void> {
  await tx
    .insert(impostazioniGiacenze)
    .values({ tenantId, preavvisoGiorni, aggiornatoDa })
    .onConflictDoUpdate({
      target: impostazioniGiacenze.tenantId,
      set: { preavvisoGiorni, aggiornatoDa, aggiornatoIl: new Date() },
    });
}

/** Per il worker (contesto di sistema): giacenze aperte con una scadenza stampata. */
export function giacenzeDaValutare(tx: Tx) {
  return tx
    .select({
      id: giacenzaEtichettata.id,
      sedeId: giacenzaEtichettata.sedeId,
      scadenza: giacenzaEtichettata.scadenza,
      avvisataInScadenza: giacenzaEtichettata.avvisataInScadenza,
      avvisataScaduta: giacenzaEtichettata.avvisataScaduta,
      nome: preparazione.nome,
      lottoInterno: preparazione.lottoInterno,
    })
    .from(giacenzaEtichettata)
    .innerJoin(preparazione, eq(preparazione.id, giacenzaEtichettata.preparazioneId))
    .where(
      and(eq(giacenzaEtichettata.stato, 'in_giacenza'), isNotNull(giacenzaEtichettata.scadenza)),
    );
}

/** Segna la soglia avvisata per la scadenza corrente (una nuova scadenza riapre gli avvisi). */
export async function segnaGiacenzaAvvisata(
  tx: Tx,
  id: string,
  soglia: 'in_scadenza' | 'scaduto',
  scadenza: string,
): Promise<void> {
  await tx
    .update(giacenzaEtichettata)
    .set(
      soglia === 'scaduto'
        ? { avvisataScaduta: scadenza, avvisataInScadenza: scadenza }
        : { avvisataInScadenza: scadenza },
    )
    .where(eq(giacenzaEtichettata.id, id));
}
