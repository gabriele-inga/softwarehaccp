/**
 * Lotti di produzione con codice da formato configurabile (F-204), dentro `withTenant`.
 * Formato, progressivi e codici prodotto sono aziendali; lotti e consumi sono della sede (la RLS
 * limita alle sedi in ambito). Il residuo non si memorizza: quantità − consumi registrati, così
 * l'eliminazione di un lotto (con i suoi consumi in cascata) ripristina le giacenze.
 */
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  codiceProdotto,
  contatoreCodiceLotto,
  etichettaProdotto,
  formatoCodiceLotto,
  fornitore,
  lotto,
  lottoProduzione,
  lottoProduzioneConsumo,
  materiaPrima,
  ricetta,
} from './schema.js';

export type RigaFormatoCodiceLotto = typeof formatoCodiceLotto.$inferSelect;
export type RigaLottoProduzione = typeof lottoProduzione.$inferSelect;
type TipoFormato = 'produzione' | 'materia_prima';

export async function leggiFormatoCodiceLotto(
  tx: Tx,
  tipo: TipoFormato,
): Promise<RigaFormatoCodiceLotto | null> {
  const [r] = await tx.select().from(formatoCodiceLotto).where(eq(formatoCodiceLotto.tipo, tipo));
  return r ?? null;
}

export async function salvaFormatoCodiceLotto(
  tx: Tx,
  v: Pick<
    typeof formatoCodiceLotto.$inferInsert,
    'tenantId' | 'tipo' | 'formato' | 'azzeramento' | 'perProdotto' | 'aggiornatoDa'
  >,
): Promise<RigaFormatoCodiceLotto> {
  const [r] = await tx
    .insert(formatoCodiceLotto)
    .values(v)
    .onConflictDoUpdate({
      target: [formatoCodiceLotto.tenantId, formatoCodiceLotto.tipo],
      set: {
        formato: v.formato,
        azzeramento: v.azzeramento,
        perProdotto: v.perProdotto,
        aggiornatoDa: v.aggiornatoDa,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning();
  if (!r) throw new Error('formato non salvato');
  return r;
}

/**
 * Prossimo progressivo per `chiave`, atomico anche con richieste in parallelo: la riga del
 * contatore resta bloccata fino alla fine della transazione.
 */
export async function prossimoProgressivo(
  tx: Tx,
  tenantId: string,
  tipo: TipoFormato,
  chiave: string,
): Promise<number> {
  const [r] = await tx
    .insert(contatoreCodiceLotto)
    .values({ tenantId, tipo, chiave, valore: 1 })
    .onConflictDoUpdate({
      target: [
        contatoreCodiceLotto.tenantId,
        contatoreCodiceLotto.tipo,
        contatoreCodiceLotto.chiave,
      ],
      set: { valore: sql`${contatoreCodiceLotto.valore} + 1`, aggiornatoIl: sql`now()` },
    })
    .returning({ valore: contatoreCodiceLotto.valore });
  if (!r) throw new Error('progressivo non assegnato');
  return r.valore;
}

/** Ricette attive con il codice prodotto per il codice lotto (se assegnato). */
export function elencoCodiciProdotto(tx: Tx) {
  return tx
    .select({
      ricettaId: ricetta.id,
      nome: ricetta.nome,
      tipo: ricetta.tipo,
      codice: codiceProdotto.codice,
    })
    .from(ricetta)
    .leftJoin(codiceProdotto, eq(codiceProdotto.ricettaId, ricetta.id))
    .where(eq(ricetta.attiva, true))
    .orderBy(asc(ricetta.nome));
}

export async function leggiCodiceProdotto(tx: Tx, ricettaId: string): Promise<string | null> {
  const [r] = await tx
    .select({ codice: codiceProdotto.codice })
    .from(codiceProdotto)
    .where(eq(codiceProdotto.ricettaId, ricettaId));
  return r?.codice ?? null;
}

/** Assegna (o toglie, con `null`) il codice prodotto. `false`: codice già di un altro prodotto. */
export async function salvaCodiceProdotto(
  tx: Tx,
  v: { tenantId: string; ricettaId: string; codice: string | null; utenteId: string },
): Promise<boolean> {
  if (v.codice === null) {
    await tx.delete(codiceProdotto).where(eq(codiceProdotto.ricettaId, v.ricettaId));
    return true;
  }
  const [altro] = await tx
    .select({ ricettaId: codiceProdotto.ricettaId })
    .from(codiceProdotto)
    .where(eq(codiceProdotto.codice, v.codice));
  if (altro && altro.ricettaId !== v.ricettaId) return false;
  await tx
    .insert(codiceProdotto)
    .values({
      tenantId: v.tenantId,
      ricettaId: v.ricettaId,
      codice: v.codice,
      aggiornatoDa: v.utenteId,
    })
    .onConflictDoUpdate({
      target: [codiceProdotto.tenantId, codiceProdotto.ricettaId],
      set: { codice: v.codice, aggiornatoDa: v.utenteId, aggiornatoIl: sql`now()` },
    });
  return true;
}

/** Durata e tipo di data dai dati di etichetta del prodotto (F-304), se indicati. */
export async function durataProdotto(
  tx: Tx,
  ricettaId: string,
): Promise<{ giorni: number; tipo: 'scadenza' | 'tmc' } | null> {
  const [r] = await tx
    .select({ giorni: etichettaProdotto.giorniDurata, tipo: etichettaProdotto.tipoData })
    .from(etichettaProdotto)
    .where(eq(etichettaProdotto.ricettaId, ricettaId));
  if (r?.giorni === null || r?.giorni === undefined) return null;
  return { giorni: r.giorni, tipo: r.tipo === 'scadenza' ? 'scadenza' : 'tmc' };
}

/** Inserisce il lotto; `null` se il codice è già usato nell'azienda. */
export async function creaLottoProduzione(
  tx: Tx,
  v: typeof lottoProduzione.$inferInsert,
): Promise<RigaLottoProduzione | null> {
  const [r] = await tx
    .insert(lottoProduzione)
    .values(v)
    .onConflictDoNothing({ target: [lottoProduzione.tenantId, lottoProduzione.codice] })
    .returning();
  return r ?? null;
}

export async function registraConsumi(
  tx: Tx,
  righe: readonly (typeof lottoProduzioneConsumo.$inferInsert)[],
): Promise<void> {
  if (righe.length > 0) await tx.insert(lottoProduzioneConsumo).values([...righe]);
}

// Riferimenti qualificati a mano: nelle select su una sola tabella drizzle scrive `"id"` senza
// tabella, che dentro la sottoquery indicherebbe la colonna di `lotto_produzione_consumo`.
const consumatoDaLotto = sql<number>`coalesce((select sum(c.quantita) from lotto_produzione_consumo c where c.lotto_id = "lotto"."id"), 0)::float8`;
// F-205: anche le quantità spedite scalano il residuo.
const residuoProduzione = sql<number>`("lotto_produzione"."quantita" - coalesce((select sum(c.quantita) from lotto_produzione_consumo c where c.da_lotto_produzione_id = "lotto_produzione"."id"), 0) - coalesce((select sum(r.quantita) from spedizione_riga r where r.lotto_produzione_id = "lotto_produzione"."id"), 0))::float8`;
const riusi = sql<number>`(select count(*)::int from lotto_produzione_consumo c where c.da_lotto_produzione_id = "lotto_produzione"."id")`;
const numeroConsumi = sql<number>`(select count(*)::int from lotto_produzione_consumo c where c.lotto_produzione_id = "lotto_produzione"."id")`;
const numeroSpedizioni = sql<number>`(select count(*)::int from spedizione_riga r where r.lotto_produzione_id = "lotto_produzione"."id")`;

/**
 * Blocca (FOR UPDATE, in ordine di id) i lotti da consumare e ne restituisce lo stato con il
 * residuo letto dopo il blocco: due produzioni in parallelo non superano la giacenza.
 */
export async function bloccaLottiDaConsumare(
  tx: Tx,
  ids: { lotti: readonly string[]; produzioni: readonly string[] },
) {
  const lotti =
    ids.lotti.length === 0
      ? []
      : await tx
          .select({ id: lotto.id })
          .from(lotto)
          .where(inArray(lotto.id, [...ids.lotti]))
          .orderBy(asc(lotto.id))
          .for('update');
  const produzioni =
    ids.produzioni.length === 0
      ? []
      : await tx
          .select({ id: lottoProduzione.id })
          .from(lottoProduzione)
          .where(inArray(lottoProduzione.id, [...ids.produzioni]))
          .orderBy(asc(lottoProduzione.id))
          .for('update');
  const datiLotti =
    lotti.length === 0
      ? []
      : await tx
          .select({
            id: lotto.id,
            sedeId: lotto.sedeId,
            quantita: lotto.quantita,
            esauritoIl: lotto.esauritoIl,
            bloccato: sql<boolean>`exists (select 1 from lotto_blocco b where b.lotto_id = "lotto"."id")`,
            consumato: consumatoDaLotto,
          })
          .from(lotto)
          .where(
            inArray(
              lotto.id,
              lotti.map((l) => l.id),
            ),
          );
  const datiProduzioni =
    produzioni.length === 0
      ? []
      : await tx
          .select({
            id: lottoProduzione.id,
            sedeId: lottoProduzione.sedeId,
            stato: lottoProduzione.stato,
            residuo: residuoProduzione,
          })
          .from(lottoProduzione)
          .where(
            inArray(
              lottoProduzione.id,
              produzioni.map((p) => p.id),
            ),
          );
  return { lotti: datiLotti, produzioni: datiProduzioni };
}

/** Lotti di produzione della sede (più recenti prima), con prodotto, residuo e riusi. */
export function elencoLottiProduzione(
  tx: Tx,
  sedeId: string,
  f: { cerca?: string | undefined; id?: string; ricettaId?: string } = {},
) {
  const cerca = f.cerca ? `%${f.cerca.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  return tx
    .select({
      lotto: lottoProduzione,
      prodotto: ricetta.nome,
      codiceProdotto: codiceProdotto.codice,
      residuo: residuoProduzione,
      riusi,
      numeroConsumi,
      numeroSpedizioni,
    })
    .from(lottoProduzione)
    .innerJoin(ricetta, eq(ricetta.id, lottoProduzione.ricettaId))
    .leftJoin(codiceProdotto, eq(codiceProdotto.ricettaId, lottoProduzione.ricettaId))
    .where(
      and(
        eq(lottoProduzione.sedeId, sedeId),
        f.id ? eq(lottoProduzione.id, f.id) : undefined,
        f.ricettaId ? eq(lottoProduzione.ricettaId, f.ricettaId) : undefined,
        cerca
          ? or(
              ilike(lottoProduzione.codice, cerca),
              ilike(ricetta.nome, cerca),
              ilike(lottoProduzione.linea, cerca),
            )
          : undefined,
      ),
    )
    .orderBy(desc(lottoProduzione.prodottoIl), desc(lottoProduzione.creatoIl))
    .limit(1000);
}
export type RigaElencoLottiProduzione = Awaited<ReturnType<typeof elencoLottiProduzione>>[number];

/** Consumi diretti di un lotto di produzione (a monte): lotti ricevuti o altri lotti prodotti. */
export async function consumiDi(tx: Tx, lottoProduzioneId: string) {
  const righe = await tx.execute<{
    lotto_id: string | null;
    lotto_produzione_id: string | null;
    codice: string;
    nome: string;
    fornitore: string | null;
    scadenza: string | null;
    quantita: string;
    unita: string | null;
  }>(sql`
    select c.lotto_id, null::uuid as lotto_produzione_id, l.codice, mp.nome, f.ragione_sociale as fornitore,
           l.scadenza::text as scadenza, c.quantita::text as quantita, l.unita
      from lotto_produzione_consumo c
      join lotto l on l.id = c.lotto_id
      join materia_prima mp on mp.id = l.materia_prima_id
      left join fornitore f on f.id = l.fornitore_id
     where c.lotto_produzione_id = ${lottoProduzioneId}
    union all
    select null::uuid, c.da_lotto_produzione_id, lp.codice, r.nome, null,
           lp.scadenza::text, c.quantita::text, lp.unita
      from lotto_produzione_consumo c
      join lotto_produzione lp on lp.id = c.da_lotto_produzione_id
      join ricetta r on r.id = lp.ricetta_id
     where c.lotto_produzione_id = ${lottoProduzioneId}
     order by 4, 3`);
  return [...righe].map((r) => ({
    lottoId: r.lotto_id,
    lottoProduzioneId: r.lotto_produzione_id,
    codice: r.codice,
    nome: r.nome,
    fornitore: r.fornitore,
    scadenza: r.scadenza,
    quantita: Number(r.quantita),
    unita: r.unita,
  }));
}

/**
 * F-273: mette in fila, fino a fine transazione, i completamenti dei lotti della sede: due fatti
 * insieme non possono consumarsi a vicenda.
 */
export async function bloccaCompletamenti(tx: Tx, sedeId: string): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('lotti_consumati:' || ${sedeId}::text, 0))`,
  );
}

/**
 * F-273: lotti di produzione ottenuti, anche a più livelli, da quello indicato (compreso). Un lotto
 * completato dopo non può consumarne uno che discende da lui.
 */
export async function discendentiLotto(tx: Tx, lottoProduzioneId: string): Promise<Set<string>> {
  const righe = await tx.execute<{ id: string }>(sql`
    with recursive valle(id) as (
      select ${lottoProduzioneId}::uuid
      union
      select c.lotto_produzione_id
        from lotto_produzione_consumo c
        join valle v on c.da_lotto_produzione_id = v.id
    )
    select id from valle`);
  return new Set([...righe].map((r) => r.id));
}

/** F-205: spedizioni di un lotto di produzione (a valle), dalla più recente. */
export async function spedizioniDiLotto(tx: Tx, lottoProduzioneId: string) {
  const righe = await tx.execute<{
    spedizione_id: string;
    cliente_id: string;
    cliente: string;
    citta: string | null;
    spedita_il: string;
    documento: string | null;
    quantita: string;
  }>(sql`
    select s.id as spedizione_id, c.id as cliente_id, c.ragione_sociale as cliente, c.citta,
           s.spedita_il::text as spedita_il, s.documento, r.quantita::text as quantita
      from spedizione_riga r
      join spedizione s on s.id = r.spedizione_id
      join cliente c on c.id = s.cliente_id
     where r.lotto_produzione_id = ${lottoProduzioneId}
     order by s.spedita_il desc, s.creato_il desc`);
  return [...righe].map((r) => ({
    spedizioneId: r.spedizione_id,
    clienteId: r.cliente_id,
    cliente: r.cliente,
    citta: r.citta,
    speditaIl: r.spedita_il,
    documento: r.documento,
    quantita: Number(r.quantita),
  }));
}

export async function leggiLottoProduzione(
  tx: Tx,
  id: string,
): Promise<RigaLottoProduzione | null> {
  const [r] = await tx.select().from(lottoProduzione).where(eq(lottoProduzione.id, id));
  return r ?? null;
}

export async function cambiaStatoLottoProduzione(
  tx: Tx,
  id: string,
  stato: RigaLottoProduzione['stato'],
): Promise<RigaLottoProduzione | null> {
  const [r] = await tx
    .update(lottoProduzione)
    .set({ stato, aggiornatoIl: sql`now()` })
    .where(eq(lottoProduzione.id, id))
    .returning();
  return r ?? null;
}

/** Elimina il lotto e, in cascata, i suoi consumi (le giacenze tornano disponibili). */
export async function eliminaLottoProduzione(tx: Tx, id: string): Promise<boolean> {
  const r = await tx
    .delete(lottoProduzione)
    .where(eq(lottoProduzione.id, id))
    .returning({ id: lottoProduzione.id });
  return r.length > 0;
}

/**
 * Lotti ricevuti disponibili nella sede: non esauriti e non bloccati (F-206). Con `dal` (F-273)
 * anche quelli segnati esauriti da quel giorno in poi: il giorno della produzione c'erano ancora.
 */
const lottoDisponibile = (sedeId: string, dal?: string) =>
  and(
    eq(lotto.sedeId, sedeId),
    dal
      ? or(
          isNull(lotto.esauritoIl),
          sql`(${lotto.esauritoIl} at time zone 'Europe/Rome')::date >= ${dal}::date`,
        )
      : isNull(lotto.esauritoIl),
    sql`not exists (select 1 from lotto_blocco b where b.lotto_id = "lotto"."id")`,
  );

/** Lotti ricevuti in giacenza (non bloccati, F-206) nella sede, con il residuo (null se la quantità manca). */
export async function lottiMateriaPrimaConResiduo(tx: Tx, sedeId: string, dal?: string) {
  const righe = await tx
    .select({
      id: lotto.id,
      materiaPrimaId: lotto.materiaPrimaId,
      materia: materiaPrima.nome,
      codice: lotto.codice,
      scadenza: lotto.scadenza,
      quantita: lotto.quantita,
      unita: lotto.unita,
      consumato: consumatoDaLotto,
      fornitore: fornitore.ragioneSociale,
      // F-243: ricevuto con esito non conforme (escluso dalla proposta FEFO).
      respinto: sql<boolean>`exists (select 1 from registrazione r where r.id = "lotto"."registrazione_id" and r.esito = 'non_conforme')`,
    })
    .from(lotto)
    .innerJoin(materiaPrima, eq(materiaPrima.id, lotto.materiaPrimaId))
    .leftJoin(fornitore, eq(fornitore.id, lotto.fornitoreId))
    .where(lottoDisponibile(sedeId, dal))
    .orderBy(asc(materiaPrima.nome), sql`${lotto.scadenza} asc nulls last`, asc(lotto.ricevutoIl))
    .limit(2000);
  return righe.map((r) => ({
    ...r,
    residuo: r.quantita === null ? null : arrotonda(r.quantita - r.consumato),
  }));
}

/**
 * F-241, issue #186: residuo dei lotti disponibili delle materie indicate, per la giacenza della
 * scorta minima. Stesso calcolo di `lottiMateriaPrimaConResiduo` («Lotti in scadenza» del
 * cruscotto): ricevuto meno il consumato nei lotti di produzione, null se la quantità manca.
 */
export async function residuiLottiMateria(
  tx: Tx,
  sedeId: string,
  materiaIds: readonly string[],
): Promise<
  {
    materiaPrimaId: string;
    unita: string | null;
    residuo: number | null;
    scadenza: string | null;
  }[]
> {
  if (materiaIds.length === 0) return [];
  const righe = await tx
    .select({
      materiaPrimaId: lotto.materiaPrimaId,
      // Collaudo M-04: la giacenza della scorta minima non conta i lotti scaduti.
      scadenza: lotto.scadenza,
      quantita: lotto.quantita,
      unita: lotto.unita,
      consumato: consumatoDaLotto,
    })
    .from(lotto)
    .where(and(lottoDisponibile(sedeId), inArray(lotto.materiaPrimaId, [...materiaIds])));
  return righe.map((r) => ({
    materiaPrimaId: r.materiaPrimaId,
    unita: r.unita,
    scadenza: r.scadenza,
    residuo: r.quantita === null ? null : arrotonda(r.quantita - r.consumato),
  }));
}

/** Arrotondamento ai millesimi (precisione delle colonne `numeric(12,3)`). */
export const arrotonda = (n: number) => Math.round(n * 1000) / 1000;
