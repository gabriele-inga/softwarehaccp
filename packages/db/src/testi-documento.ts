/**
 * F-238 (corsia A): testo scritto nel software di un documento dell'archivio. Query dentro
 * `withTenant` (RLS del tenant e `sede_scope`, sede nulla = aziendale).
 */
import { and, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { documentoTesto, documentoVersione } from './schema.js';

export async function leggiTestoDocumento(tx: Tx, documentoId: string) {
  const [r] = await tx
    .select()
    .from(documentoTesto)
    .where(eq(documentoTesto.documentoId, documentoId))
    .limit(1);
  return r ?? null;
}

/** Salvataggio automatico della bozza (crea la riga se il documento non ha ancora un testo). */
export async function salvaBozzaTesto(
  tx: Tx,
  v: {
    tenantId: string;
    sedeId: string | null;
    documentoId: string;
    bozza: unknown;
    utenteId: string;
  },
) {
  const ora = new Date();
  const [r] = await tx
    .insert(documentoTesto)
    .values({
      tenantId: v.tenantId,
      sedeId: v.sedeId,
      documentoId: v.documentoId,
      contenuto: { blocchi: [] },
      bozza: v.bozza,
      bozzaIl: ora,
      aggiornatoDa: v.utenteId,
    })
    .onConflictDoUpdate({
      target: [documentoTesto.tenantId, documentoTesto.documentoId],
      set: { bozza: v.bozza, bozzaIl: ora },
    })
    .returning();
  if (!r) throw new Error('Bozza non salvata');
  return r;
}

/** Testo diventato versione: la bozza si svuota. */
export async function salvaTestoDocumento(
  tx: Tx,
  v: {
    tenantId: string;
    sedeId: string | null;
    documentoId: string;
    contenuto: unknown;
    versioneId: string;
    utenteId: string;
  },
) {
  const ora = new Date();
  const [r] = await tx
    .insert(documentoTesto)
    .values({
      tenantId: v.tenantId,
      sedeId: v.sedeId,
      documentoId: v.documentoId,
      contenuto: v.contenuto,
      versioneId: v.versioneId,
      aggiornatoDa: v.utenteId,
    })
    .onConflictDoUpdate({
      target: [documentoTesto.tenantId, documentoTesto.documentoId],
      set: {
        contenuto: v.contenuto,
        versioneId: v.versioneId,
        bozza: null,
        bozzaIl: null,
        aggiornatoDa: v.utenteId,
        aggiornatoIl: ora,
      },
    })
    .returning();
  if (!r) throw new Error('Testo non salvato');
  return r;
}

/** Versione del documento (per verificare che il file salvato sia del documento giusto). */
export async function versioneDelDocumento(tx: Tx, documentoId: string, versioneId: string) {
  const [r] = await tx
    .select()
    .from(documentoVersione)
    .where(
      and(eq(documentoVersione.id, versioneId), eq(documentoVersione.documentoId, documentoId)),
    )
    .limit(1);
  return r ?? null;
}
