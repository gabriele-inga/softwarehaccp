/**
 * Clienti delle spedizioni (aziendali) e spedizioni dei lotti di produzione (F-205), dentro
 * `withTenant`. Le spedizioni sono della sede (la RLS limita alle sedi in ambito); le righe
 * scalano il residuo del lotto (calcolato in `lotti-produzione.ts`, mai memorizzato).
 */
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import { cliente, lottoProduzione, ricetta, spedizione, spedizioneRiga } from './schema.js';

export type RigaCliente = typeof cliente.$inferSelect;
export type NuovoClienteDb = Omit<typeof cliente.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>;

const like = (t: string) => `%${t.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
const numeroSpedizioni = sql<number>`(select count(*)::int from spedizione s where s.cliente_id = "cliente"."id")`;

export function elencoClienti(
  tx: Tx,
  f: { cerca?: string | undefined; tutti?: boolean | undefined; id?: string } = {},
) {
  const cond: (SQL | undefined)[] = [
    f.tutti || f.id ? undefined : eq(cliente.attivo, true),
    f.id ? eq(cliente.id, f.id) : undefined,
    f.cerca
      ? or(
          ilike(cliente.ragioneSociale, like(f.cerca)),
          ilike(cliente.citta, like(f.cerca)),
          ilike(cliente.partitaIva, like(f.cerca)),
        )
      : undefined,
  ];
  return tx
    .select({ cliente, spedizioni: numeroSpedizioni })
    .from(cliente)
    .where(and(...cond))
    .orderBy(asc(cliente.ragioneSociale))
    .limit(2000);
}
export type RigaElencoClienti = Awaited<ReturnType<typeof elencoClienti>>[number];

export async function leggiCliente(tx: Tx, id: string): Promise<RigaCliente | null> {
  const [r] = await tx.select().from(cliente).where(eq(cliente.id, id));
  return r ?? null;
}

export async function creaCliente(tx: Tx, v: NuovoClienteDb): Promise<RigaCliente> {
  const [r] = await tx.insert(cliente).values(v).returning();
  if (!r) throw new Error('cliente non creato');
  return r;
}

export async function modificaCliente(
  tx: Tx,
  id: string,
  campi: Partial<Omit<NuovoClienteDb, 'tenantId' | 'creatoDa'>>,
): Promise<RigaCliente | null> {
  const [r] = await tx
    .update(cliente)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(cliente.id, id))
    .returning();
  return r ?? null;
}

export async function creaSpedizione(
  tx: Tx,
  v: Omit<typeof spedizione.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
  righe: readonly { lottoProduzioneId: string; quantita: number }[],
): Promise<string> {
  const [s] = await tx.insert(spedizione).values(v).returning({ id: spedizione.id });
  if (!s) throw new Error('spedizione non creata');
  await tx.insert(spedizioneRiga).values(
    righe.map((r) => ({
      tenantId: v.tenantId,
      sedeId: v.sedeId,
      spedizioneId: s.id,
      lottoProduzioneId: r.lottoProduzioneId,
      quantita: r.quantita,
    })),
  );
  return s.id;
}

/** Elimina la spedizione e, in cascata, le sue righe (il residuo dei lotti torna disponibile). */
export async function eliminaSpedizione(tx: Tx, id: string): Promise<boolean> {
  const r = await tx
    .delete(spedizione)
    .where(eq(spedizione.id, id))
    .returning({ id: spedizione.id });
  return r.length > 0;
}

/**
 * Spedizioni della sede (più recenti prima) con il cliente; le righe con `righeDi`.
 * `cerca` trova cliente, documento, codice del lotto o prodotto spedito.
 */
export function elencoSpedizioni(
  tx: Tx,
  sedeId: string,
  f: {
    cerca?: string | undefined;
    clienteId?: string | undefined;
    lottoProduzioneId?: string | undefined;
    dal?: string | undefined;
    al?: string | undefined;
    id?: string;
  } = {},
) {
  const conRiga = (cond: SQL) =>
    sql`exists (select 1 from spedizione_riga r join lotto_produzione lp on lp.id = r.lotto_produzione_id join ricetta rc on rc.id = lp.ricetta_id where r.spedizione_id = ${spedizione.id} and ${cond})`;
  return tx
    .select({ spedizione, cliente: cliente.ragioneSociale, citta: cliente.citta })
    .from(spedizione)
    .innerJoin(cliente, eq(cliente.id, spedizione.clienteId))
    .where(
      and(
        eq(spedizione.sedeId, sedeId),
        f.id ? eq(spedizione.id, f.id) : undefined,
        f.clienteId ? eq(spedizione.clienteId, f.clienteId) : undefined,
        f.dal ? gte(spedizione.speditaIl, f.dal) : undefined,
        f.al ? lte(spedizione.speditaIl, f.al) : undefined,
        f.lottoProduzioneId
          ? conRiga(sql`r.lotto_produzione_id = ${f.lottoProduzioneId}`)
          : undefined,
        f.cerca
          ? or(
              ilike(cliente.ragioneSociale, like(f.cerca)),
              ilike(spedizione.documento, like(f.cerca)),
              conRiga(sql`(lp.codice ilike ${like(f.cerca)} or rc.nome ilike ${like(f.cerca)})`),
            )
          : undefined,
      ),
    )
    .orderBy(desc(spedizione.speditaIl), desc(spedizione.creatoIl))
    .limit(1000);
}
export type RigaElencoSpedizioni = Awaited<ReturnType<typeof elencoSpedizioni>>[number];

/** Righe delle spedizioni indicate, con codice, prodotto, scadenza e unità del lotto. */
export function righeDi(tx: Tx, spedizioni: readonly string[]) {
  if (spedizioni.length === 0) return Promise.resolve([]);
  return tx
    .select({
      spedizioneId: spedizioneRiga.spedizioneId,
      lottoProduzioneId: spedizioneRiga.lottoProduzioneId,
      quantita: spedizioneRiga.quantita,
      codice: lottoProduzione.codice,
      prodotto: ricetta.nome,
      scadenza: lottoProduzione.scadenza,
      unita: lottoProduzione.unita,
    })
    .from(spedizioneRiga)
    .innerJoin(lottoProduzione, eq(lottoProduzione.id, spedizioneRiga.lottoProduzioneId))
    .innerJoin(ricetta, eq(ricetta.id, lottoProduzione.ricettaId))
    .where(inArray(spedizioneRiga.spedizioneId, [...spedizioni]))
    .orderBy(asc(ricetta.nome), asc(lottoProduzione.codice));
}

/** F-279: tutti i clienti dell'azienda (anche disattivati, senza tetto) per l'import da CSV. */
export function tuttiIClienti(tx: Tx): Promise<RigaCliente[]> {
  return tx.select().from(cliente).orderBy(asc(cliente.creatoIl), asc(cliente.id));
}
