/**
 * F-171: dati legali dell'azienda (titolare, sede legale, REA, PEC, visura) e SCIA della sede,
 * dentro `withTenant` (RLS tenant; la SCIA anche `sede_scope`). Una riga per azienda e una per
 * sede, create al primo salvataggio e poi aggiornate.
 */
import { eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { datiLegaliAzienda, sciaSede } from './schema.js';

export type RigaDatiLegali = typeof datiLegaliAzienda.$inferSelect;
export type RigaSciaSede = typeof sciaSede.$inferSelect;

type CampiDatiLegali = Partial<
  Omit<RigaDatiLegali, 'id' | 'tenantId' | 'aggiornatoDa' | 'creatoIl' | 'aggiornatoIl'>
>;
type CampiScia = Partial<
  Omit<RigaSciaSede, 'id' | 'tenantId' | 'sedeId' | 'aggiornatoDa' | 'creatoIl' | 'aggiornatoIl'>
>;

export async function leggiDatiLegali(tx: Tx): Promise<RigaDatiLegali | null> {
  const [r] = await tx.select().from(datiLegaliAzienda);
  return r ?? null;
}

/** Crea o aggiorna la riga dell'azienda con i soli campi passati. */
export async function salvaDatiLegali(
  tx: Tx,
  o: { tenantId: string; utenteId: string; campi: CampiDatiLegali },
): Promise<RigaDatiLegali> {
  const [r] = await tx
    .insert(datiLegaliAzienda)
    .values({ tenantId: o.tenantId, aggiornatoDa: o.utenteId, ...o.campi })
    .onConflictDoUpdate({
      target: [datiLegaliAzienda.tenantId],
      set: { ...o.campi, aggiornatoDa: o.utenteId, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('dati legali non salvati');
  return r;
}

export async function leggiSciaSede(tx: Tx, sedeId: string): Promise<RigaSciaSede | null> {
  const [r] = await tx.select().from(sciaSede).where(eq(sciaSede.sedeId, sedeId));
  return r ?? null;
}

/** Crea o aggiorna la SCIA della sede con i soli campi passati. */
export async function salvaSciaSede(
  tx: Tx,
  o: { tenantId: string; sedeId: string; utenteId: string; campi: CampiScia },
): Promise<RigaSciaSede> {
  const [r] = await tx
    .insert(sciaSede)
    .values({ tenantId: o.tenantId, sedeId: o.sedeId, aggiornatoDa: o.utenteId, ...o.campi })
    .onConflictDoUpdate({
      target: [sciaSede.tenantId, sciaSede.sedeId],
      set: { ...o.campi, aggiornatoDa: o.utenteId, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('SCIA non salvata');
  return r;
}
