/**
 * F-207 (corsia A): dati del food cost dentro `withTenant`. Ricette e schede delle materie prime
 * sono della corsia B (F-300, F-301): qui si leggono soltanto. Il costo d'acquisto dei lotti
 * ricevuti e i parametri del prodotto sono tabelle della corsia A.
 */
import { eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { foodCostProdotto, lottoCosto } from './schema.js';

export type RigaFoodCostProdotto = typeof foodCostProdotto.$inferSelect;

export function elencoParametriFoodCost(tx: Tx): Promise<RigaFoodCostProdotto[]> {
  return tx.select().from(foodCostProdotto);
}

export async function salvaParametriFoodCost(
  tx: Tx,
  d: Omit<typeof foodCostProdotto.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<{ prima: RigaFoodCostProdotto | null; dopo: RigaFoodCostProdotto }> {
  const [prima] = await tx
    .select()
    .from(foodCostProdotto)
    .where(eq(foodCostProdotto.ricettaId, d.ricettaId));
  const campi = {
    manodoperaKg: d.manodoperaKg ?? null,
    energiaKg: d.energiaKg ?? null,
    speseGeneraliPerc: d.speseGeneraliPerc ?? null,
    imballoPezzo: d.imballoPezzo ?? null,
    etichettaPezzo: d.etichettaPezzo ?? null,
    margineObiettivoPerc: d.margineObiettivoPerc ?? null,
    ivaPerc: d.ivaPerc ?? null,
    prezzoAttuale: d.prezzoAttuale ?? null,
    aggiornatoDa: d.aggiornatoDa ?? null,
  };
  const [dopo] = await tx
    .insert(foodCostProdotto)
    .values(d)
    .onConflictDoUpdate({
      target: [foodCostProdotto.tenantId, foodCostProdotto.ricettaId],
      set: { ...campi, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!dopo) throw new Error('parametri non salvati');
  return { prima: prima ?? null, dopo };
}

/**
 * Ultimo costo d'acquisto di ogni materia prima (il più recente tra i lotti delle sedi in
 * ambito, per data di ricevimento).
 */
export async function ultimiCostiMaterie(tx: Tx) {
  const righe = await tx.execute<{
    materia_prima_id: string;
    costo_unitario: string;
    unita: 'kg' | 'l' | 'pz';
  }>(sql`
    select distinct on (l.materia_prima_id) l.materia_prima_id, c.costo_unitario, c.unita
      from lotto_costo c join lotto l on l.id = c.lotto_id
     order by l.materia_prima_id, l.ricevuto_il desc, c.creato_il desc`);
  return new Map(
    [...righe].map((r) => [
      r.materia_prima_id,
      { importo: Number(r.costo_unitario), unita: r.unita },
    ]),
  );
}

export async function salvaCostoLotto(
  tx: Tx,
  d: { tenantId: string; sedeId: string; lottoId: string; costoUnitario: number; unita: string },
): Promise<void> {
  await tx
    .insert(lottoCosto)
    .values(d)
    .onConflictDoUpdate({
      target: [lottoCosto.tenantId, lottoCosto.lottoId],
      set: { costoUnitario: d.costoUnitario, unita: d.unita },
    });
}

export async function costiDeiLotti(tx: Tx, lottoIds: readonly string[]) {
  if (lottoIds.length === 0) return new Map<string, { costoUnitario: number; unita: string }>();
  const righe = await tx
    .select()
    .from(lottoCosto)
    .where(inArray(lottoCosto.lottoId, [...lottoIds]));
  return new Map(righe.map((r) => [r.lottoId, { costoUnitario: r.costoUnitario, unita: r.unita }]));
}
