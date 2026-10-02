/**
 * Controlli attesi (F-029): allineamento delle finestre future di un punto con quelle calcolate
 * dalla frequenza e chiusura delle finestre scadute. Da usare dentro `withTenant`.
 * Le finestre già iniziate non vengono mai toccate: si rigenerano solo quelle future.
 */
import { and, eq, gt, gte, inArray, lt, lte, notInArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { controlloAtteso, puntoControllo, sede } from './schema.js';

export interface FinestraAttesa {
  inizio: Date;
  fine: Date;
}

/**
 * Porta i controlli attesi del punto a coincidere con `finestre`: inserisce quelle ancora aperte
 * o future che mancano (o riattiva quelle annullate) e annulla quelle **future** non più
 * previste. Una finestra già iniziata non viene mai annullata.
 */
export async function allineaAttesi(
  tx: Tx,
  punto: { tenantId: string; sedeId: string; id: string },
  finestre: readonly FinestraAttesa[],
  adesso: Date,
): Promise<{ inserite: number; annullate: number }> {
  const future = finestre.filter((f) => f.fine > adesso);
  let inserite = 0;
  if (future.length > 0) {
    const righe = await tx
      .insert(controlloAtteso)
      .values(
        future.map((f) => ({
          tenantId: punto.tenantId,
          sedeId: punto.sedeId,
          puntoControlloId: punto.id,
          finestraInizio: f.inizio,
          finestraFine: f.fine,
        })),
      )
      .onConflictDoUpdate({
        target: [controlloAtteso.puntoControlloId, controlloAtteso.finestraInizio],
        set: {
          stato: 'atteso',
          finestraFine: sql`excluded.finestra_fine`,
          aggiornatoIl: sql`now()`,
        },
        setWhere: eq(controlloAtteso.stato, 'annullato'),
      })
      .returning({ id: controlloAtteso.id });
    inserite = righe.length;
  }
  const inizi = future.map((f) => f.inizio);
  const annullate = await tx
    .update(controlloAtteso)
    .set({ stato: 'annullato', aggiornatoIl: sql`now()` })
    .where(
      and(
        eq(controlloAtteso.puntoControlloId, punto.id),
        eq(controlloAtteso.stato, 'atteso'),
        gt(controlloAtteso.finestraInizio, adesso),
        ...(inizi.length > 0 ? [notInArray(controlloAtteso.finestraInizio, inizi)] : []),
      ),
    )
    .returning({ id: controlloAtteso.id });
  return { inserite, annullate: annullate.length };
}

/** Finestre chiuse senza registrazione ⇒ `mancato`. Restituisce gli id dei controlli chiusi. */
export async function segnaMancati(tx: Tx, adesso: Date): Promise<string[]> {
  const righe = await tx
    .update(controlloAtteso)
    .set({ stato: 'mancato', aggiornatoIl: sql`now()` })
    .where(and(eq(controlloAtteso.stato, 'atteso'), lte(controlloAtteso.finestraFine, adesso)))
    .returning({ id: controlloAtteso.id });
  return righe.map((r) => r.id);
}

/**
 * F-068: dettagli dei controlli mancati per l'avviso, solo di punti attivi e configurati,
 * ordinati per sede e finestra.
 */
export function descriviMancati(tx: Tx, ids: readonly string[]) {
  if (ids.length === 0) return Promise.resolve([]);
  return tx
    .select({
      id: controlloAtteso.id,
      sedeId: controlloAtteso.sedeId,
      sedeNome: sede.nome,
      puntoId: puntoControllo.id,
      puntoNome: puntoControllo.nome,
      finestraFine: controlloAtteso.finestraFine,
    })
    .from(controlloAtteso)
    .innerJoin(puntoControllo, eq(puntoControllo.id, controlloAtteso.puntoControlloId))
    .innerJoin(sede, eq(sede.id, controlloAtteso.sedeId))
    .where(
      and(
        inArray(controlloAtteso.id, [...ids]),
        eq(puntoControllo.attivo, true),
        eq(puntoControllo.configurato, true),
      ),
    )
    .orderBy(controlloAtteso.sedeId, controlloAtteso.finestraFine);
}

/** Punti di controllo del contesto con i dati che servono alla pianificazione. */
export function puntiDaPianificare(tx: Tx, ids?: string[]) {
  return tx
    .select({
      id: puntoControllo.id,
      tenantId: puntoControllo.tenantId,
      sedeId: puntoControllo.sedeId,
      frequenza: puntoControllo.frequenza,
      configurato: puntoControllo.configurato,
      attivo: puntoControllo.attivo,
    })
    .from(puntoControllo)
    .where(ids ? inArray(puntoControllo.id, ids) : undefined);
}

/** Controlli attesi di una sede in un intervallo (per la schermata "Oggi", F-032). */
export function attesiDellaSede(tx: Tx, sedeId: string, da: Date, a: Date) {
  return tx
    .select()
    .from(controlloAtteso)
    .where(
      and(
        eq(controlloAtteso.sedeId, sedeId),
        lte(controlloAtteso.finestraInizio, a),
        gt(controlloAtteso.finestraFine, da),
      ),
    )
    .orderBy(controlloAtteso.finestraInizio);
}

/**
 * F-161: controlli ancora attesi con la finestra aperta che si chiude entro `entroMinuti`, di
 * punti attivi e configurati, non ancora avvisati.
 */
export function attesiInScadenza(tx: Tx, adesso: Date, entroMinuti: number) {
  const limite = new Date(adesso.getTime() + entroMinuti * 60_000);
  return tx
    .select({
      id: controlloAtteso.id,
      sedeId: controlloAtteso.sedeId,
      sedeNome: sede.nome,
      puntoNome: puntoControllo.nome,
      finestraFine: controlloAtteso.finestraFine,
    })
    .from(controlloAtteso)
    .innerJoin(puntoControllo, eq(puntoControllo.id, controlloAtteso.puntoControlloId))
    .innerJoin(sede, eq(sede.id, controlloAtteso.sedeId))
    .where(
      and(
        eq(controlloAtteso.stato, 'atteso'),
        eq(controlloAtteso.avvisatoInScadenza, false),
        lte(controlloAtteso.finestraInizio, adesso),
        gt(controlloAtteso.finestraFine, adesso),
        lte(controlloAtteso.finestraFine, limite),
        eq(puntoControllo.attivo, true),
        eq(puntoControllo.configurato, true),
      ),
    )
    .orderBy(controlloAtteso.sedeId, controlloAtteso.finestraFine);
}

export async function segnaAvvisatiInScadenza(tx: Tx, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .update(controlloAtteso)
    .set({ avvisatoInScadenza: true, aggiornatoIl: sql`now()` })
    .where(inArray(controlloAtteso.id, [...ids]));
}

/** F-097: finestre registrate della sede nel periodo (escluse le annullate) con il punto. */
export function controlliDelPeriodo(tx: Tx, sedeId: string, da: Date, a: Date) {
  return tx
    .select({
      id: controlloAtteso.id,
      puntoId: controlloAtteso.puntoControlloId,
      nome: puntoControllo.nome,
      inizio: controlloAtteso.finestraInizio,
      stato: controlloAtteso.stato,
    })
    .from(controlloAtteso)
    .innerJoin(puntoControllo, eq(puntoControllo.id, controlloAtteso.puntoControlloId))
    .where(
      and(
        eq(controlloAtteso.sedeId, sedeId),
        gte(controlloAtteso.finestraInizio, da),
        lt(controlloAtteso.finestraInizio, a),
        notInArray(controlloAtteso.stato, ['annullato']),
      ),
    )
    .orderBy(controlloAtteso.finestraInizio, puntoControllo.nome);
}

/** F-097: punti attivi e configurati della sede, con la frequenza (per i controlli previsti). */
export function puntiPianificatiDellaSede(tx: Tx, sedeId: string) {
  return tx
    .select({
      id: puntoControllo.id,
      nome: puntoControllo.nome,
      frequenza: puntoControllo.frequenza,
    })
    .from(puntoControllo)
    .where(
      and(
        eq(puntoControllo.sedeId, sedeId),
        eq(puntoControllo.attivo, true),
        eq(puntoControllo.configurato, true),
      ),
    );
}
