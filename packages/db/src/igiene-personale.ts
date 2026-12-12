/**
 * Disponibilità alla manipolazione (F-220, corsia B): periodi di non disponibilità degli addetti
 * e conservazione. Query dentro `withTenant`; l'accesso per ruolo lo verifica l'api.
 */
import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Tx } from './client.js';
import { idoneitaManipolazione, impostazioniIgienePersonale } from './schema.js';

export type RigaNonDisponibilita = typeof idoneitaManipolazione.$inferSelect;

export function periodiNonDisponibilita(tx: Tx): Promise<RigaNonDisponibilita[]> {
  return tx
    .select()
    .from(idoneitaManipolazione)
    .orderBy(desc(idoneitaManipolazione.dal), desc(idoneitaManipolazione.creatoIl));
}

export async function leggiNonDisponibilita(
  tx: Tx,
  id: string,
): Promise<RigaNonDisponibilita | null> {
  const [r] = await tx.select().from(idoneitaManipolazione).where(eq(idoneitaManipolazione.id, id));
  return r ?? null;
}

export async function nonDisponibilitaInCorso(
  tx: Tx,
  addettoId: string,
): Promise<RigaNonDisponibilita | null> {
  const [r] = await tx
    .select()
    .from(idoneitaManipolazione)
    .where(and(eq(idoneitaManipolazione.addettoId, addettoId), isNull(idoneitaManipolazione.al)));
  return r ?? null;
}

export async function apriNonDisponibilita(
  tx: Tx,
  d: {
    tenantId: string;
    addettoId: string;
    motivo: string;
    dal: string;
    segnalataDaAddetto: boolean;
    registratoDa: string;
  },
): Promise<RigaNonDisponibilita> {
  const [r] = await tx.insert(idoneitaManipolazione).values(d).returning();
  if (!r) throw new Error('periodo non creato');
  return r;
}

export async function chiudiNonDisponibilita(
  tx: Tx,
  id: string,
  al: string,
  chiusoDa: string,
): Promise<RigaNonDisponibilita | null> {
  const [r] = await tx
    .update(idoneitaManipolazione)
    .set({ al, chiusoDa, aggiornatoIl: new Date() })
    .where(and(eq(idoneitaManipolazione.id, id), isNull(idoneitaManipolazione.al)))
    .returning();
  return r ?? null;
}

/** Cancella un periodo chiuso (fine della conservazione). */
export async function cancellaNonDisponibilita(tx: Tx, id: string): Promise<boolean> {
  const righe = await tx
    .delete(idoneitaManipolazione)
    .where(and(eq(idoneitaManipolazione.id, id), isNotNull(idoneitaManipolazione.al)))
    .returning({ id: idoneitaManipolazione.id });
  return righe.length > 0;
}

export async function leggiConservazioneIgiene(tx: Tx): Promise<number | null> {
  const [r] = await tx.select().from(impostazioniIgienePersonale).limit(1);
  return r?.conservazioneGiorni ?? null;
}

export async function salvaConservazioneIgiene(
  tx: Tx,
  tenantId: string,
  conservazioneGiorni: number | null,
): Promise<void> {
  await tx
    .insert(impostazioniIgienePersonale)
    .values({ tenantId, conservazioneGiorni })
    .onConflictDoUpdate({
      target: impostazioniIgienePersonale.tenantId,
      set: { conservazioneGiorni, aggiornatoIl: new Date() },
    });
}
