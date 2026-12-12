/**
 * Iscrizioni Web Push (F-094, corsia B): globali per utente. L'utente gestisce le proprie
 * (`withUtente`); il worker le legge nel contesto di sistema, aggiorna gli errori e cancella
 * quelle che il servizio push dichiara scadute.
 */
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { sottoscrizionePush, tenant } from './schema.js';

export type RigaSottoscrizionePush = typeof sottoscrizionePush.$inferSelect;

export async function salvaSottoscrizionePush(
  tx: Tx,
  utenteId: string,
  v: { endpoint: string; p256dh: string; auth: string; dispositivo: string | null },
): Promise<RigaSottoscrizionePush> {
  const [r] = await tx
    .insert(sottoscrizionePush)
    .values({ utenteId, ...v })
    .onConflictDoUpdate({
      target: [sottoscrizionePush.utenteId, sottoscrizionePush.endpoint],
      set: {
        p256dh: v.p256dh,
        auth: v.auth,
        dispositivo: v.dispositivo,
        errori: 0,
        aggiornataIl: new Date(),
      },
    })
    .returning();
  if (!r) throw new Error('iscrizione non salvata');
  return r;
}

/** Iscrizioni dell'utente (nel profilo: solo le proprie per la RLS). */
export function sottoscrizioniPush(tx: Tx, utenteId: string) {
  return tx
    .select()
    .from(sottoscrizionePush)
    .where(eq(sottoscrizionePush.utenteId, utenteId))
    .orderBy(sottoscrizionePush.creataIl);
}

/** Disiscrizione di un dispositivo dell'utente; quante righe tolte (0 se già assente). */
export async function eliminaSottoscrizionePush(
  tx: Tx,
  utenteId: string,
  endpoint: string,
): Promise<number> {
  const righe = await tx
    .delete(sottoscrizionePush)
    .where(
      and(eq(sottoscrizionePush.utenteId, utenteId), eq(sottoscrizionePush.endpoint, endpoint)),
    )
    .returning({ id: sottoscrizionePush.id });
  return righe.length;
}

/** Worker: esito di un invio a un'iscrizione (scaduta ⇒ cancellata). */
export async function esitoSottoscrizionePush(
  tx: Tx,
  id: string,
  esito: 'consegnato' | 'scaduta' | 'errore',
  adesso: Date,
): Promise<void> {
  if (esito === 'scaduta') {
    await tx.delete(sottoscrizionePush).where(eq(sottoscrizionePush.id, id));
    return;
  }
  await tx
    .update(sottoscrizionePush)
    .set(
      esito === 'consegnato'
        ? { errori: 0, ultimoInvioIl: adesso }
        : { errori: sql`${sottoscrizionePush.errori} + 1` },
    )
    .where(eq(sottoscrizionePush.id, id));
}

/** Piano e feature flag del tenant del contesto (per le funzioni a pagamento nel worker). */
export async function pianoTenant(
  tx: Tx,
): Promise<{ piano: string; featureFlags: unknown } | null> {
  const [r] = await tx
    .select({ piano: tenant.piano, featureFlags: tenant.featureFlags })
    .from(tenant);
  return r ?? null;
}
