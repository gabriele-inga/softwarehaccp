/**
 * F-240: codici delle materie prime (segnaposto `{PROD}`) e codici lotto interni dei lotti
 * ricevuti, dentro `withTenant`. Il formato e il progressivo sono quelli di F-204
 * (`formato_codice_lotto` / `contatore_codice_lotto` con tipo `materia_prima`).
 */
import { asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { codiceMateriaPrima, lottoInterno, materiaPrima } from './schema.js';

/** Materie prime attive con il loro codice (anche senza). */
export function elencoCodiciMateria(tx: Tx) {
  return tx
    .select({
      materiaPrimaId: materiaPrima.id,
      nome: materiaPrima.nome,
      codice: codiceMateriaPrima.codice,
    })
    .from(materiaPrima)
    .leftJoin(codiceMateriaPrima, eq(codiceMateriaPrima.materiaPrimaId, materiaPrima.id))
    .where(eq(materiaPrima.attiva, true))
    .orderBy(asc(materiaPrima.nome));
}

export async function leggiCodiceMateria(tx: Tx, materiaPrimaId: string): Promise<string | null> {
  const [r] = await tx
    .select({ codice: codiceMateriaPrima.codice })
    .from(codiceMateriaPrima)
    .where(eq(codiceMateriaPrima.materiaPrimaId, materiaPrimaId));
  return r?.codice ?? null;
}

/** Assegna (o toglie, con `null`) il codice. `false`: codice già di un'altra materia prima. */
export async function salvaCodiceMateria(
  tx: Tx,
  v: { tenantId: string; materiaPrimaId: string; codice: string | null; utenteId: string },
): Promise<boolean> {
  if (v.codice === null) {
    await tx
      .delete(codiceMateriaPrima)
      .where(eq(codiceMateriaPrima.materiaPrimaId, v.materiaPrimaId));
    return true;
  }
  const [altro] = await tx
    .select({ materiaPrimaId: codiceMateriaPrima.materiaPrimaId })
    .from(codiceMateriaPrima)
    .where(eq(codiceMateriaPrima.codice, v.codice));
  if (altro && altro.materiaPrimaId !== v.materiaPrimaId) return false;
  await tx
    .insert(codiceMateriaPrima)
    .values({
      tenantId: v.tenantId,
      materiaPrimaId: v.materiaPrimaId,
      codice: v.codice,
      aggiornatoDa: v.utenteId,
    })
    .onConflictDoUpdate({
      target: [codiceMateriaPrima.tenantId, codiceMateriaPrima.materiaPrimaId],
      set: { codice: v.codice, aggiornatoDa: v.utenteId, aggiornatoIl: sql`now()` },
    });
  return true;
}

/** Codice lotto interno di un lotto ricevuto; `false` se il codice è già usato nell'azienda. */
export async function creaLottoInterno(
  tx: Tx,
  v: { tenantId: string; sedeId: string; lottoId: string; codice: string },
): Promise<boolean> {
  const r = await tx
    .insert(lottoInterno)
    .values(v)
    .onConflictDoNothing({ target: [lottoInterno.tenantId, lottoInterno.codice] })
    .returning({ id: lottoInterno.id });
  return r.length > 0;
}

/** `true` se il codice interno è già usato nell'azienda. */
export async function codiceInternoUsato(tx: Tx, codice: string): Promise<boolean> {
  const [r] = await tx
    .select({ id: lottoInterno.id })
    .from(lottoInterno)
    .where(eq(lottoInterno.codice, codice));
  return r !== undefined;
}
