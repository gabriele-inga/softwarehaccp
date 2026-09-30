/**
 * Notifiche in-app (F-066, docs/09): l'evento scrive nell'outbox nella propria transazione; il
 * job `notifiche-smista` risolve i destinatari (ruoli o utenti indicati, membership attive e
 * valide, ambito di sede) e crea una notifica per utente, senza doppioni (utente + chiave).
 */
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { notifica, notificaOutbox } from './schema.js';

export interface NuovaNotifica {
  tenantId: string;
  /** `null` = aziendale (tutte le sedi). */
  sedeId: string | null;
  evento: string;
  /** Chiave di deduplica (per utente). */
  chiave: string;
  titolo: string;
  corpo?: string | null;
  link: string;
  ruoli?: readonly string[];
  utenti?: readonly string[];
  /** Di solito chi ha causato l'evento. */
  escludi?: readonly string[];
}

export async function accodaNotifica(tx: Tx, n: NuovaNotifica): Promise<void> {
  await tx.insert(notificaOutbox).values({
    tenantId: n.tenantId,
    sedeId: n.sedeId,
    evento: n.evento,
    chiave: n.chiave,
    titolo: n.titolo,
    corpo: n.corpo ?? null,
    link: n.link,
    destinatari: {
      ruoli: [...(n.ruoli ?? [])],
      utenti: [...(n.utenti ?? [])],
      escludi: [...(n.escludi ?? [])],
    },
  });
}

interface Destinatari {
  ruoli: string[];
  utenti: string[];
  escludi: string[];
}

/** Smista l'outbox del tenant del contesto (di sistema). Restituisce eventi e notifiche creati. */
export async function smistaNotifiche(
  tx: Tx,
  limite = 500,
): Promise<{ eventi: number; notifiche: number }> {
  const eventi = await tx
    .select()
    .from(notificaOutbox)
    .where(isNull(notificaOutbox.elaborataIl))
    .orderBy(notificaOutbox.creataIl)
    .limit(limite)
    .for('update', { skipLocked: true });
  let notifiche = 0;
  for (const e of eventi) {
    const d = e.destinatari as Destinatari;
    // Membership attive e valide, con il ruolo o l'utente indicato e la sede nell'ambito.
    const righe = await tx.execute<{ utente_id: string }>(sql`
      select distinct m.utente_id
      from membership m
      where m.tenant_id = ${e.tenantId}
        and m.stato = 'attivo'
        and (m.valido_al is null or m.valido_al > now())
        and (
          m.ruolo::text in (select jsonb_array_elements_text(${JSON.stringify(d.ruoli)}::jsonb))
          or m.utente_id::text in (select jsonb_array_elements_text(${JSON.stringify(d.utenti)}::jsonb))
        )
        and m.utente_id::text not in (select jsonb_array_elements_text(${JSON.stringify(d.escludi)}::jsonb))
        and (
          ${e.sedeId}::uuid is null
          or m.tutte_le_sedi
          or exists (
            select 1 from membership_sede ms
            where ms.membership_id = m.id and ms.sede_id = ${e.sedeId}::uuid
          )
        )`);
    const utenti = [...righe].map((r) => r.utente_id);
    if (utenti.length > 0) {
      const inserite = await tx
        .insert(notifica)
        .values(
          utenti.map((utenteId) => ({
            tenantId: e.tenantId,
            utenteId,
            sedeId: e.sedeId,
            evento: e.evento,
            titolo: e.titolo,
            corpo: e.corpo,
            link: e.link,
            chiaveDedup: e.chiave,
          })),
        )
        .onConflictDoNothing({ target: [notifica.utenteId, notifica.chiaveDedup] })
        .returning({ id: notifica.id });
      notifiche += inserite.length;
    }
    await tx
      .update(notificaOutbox)
      .set({ elaborataIl: sql`now()` })
      .where(eq(notificaOutbox.id, e.id));
  }
  return { eventi: eventi.length, notifiche };
}

export type RigaNotifica = typeof notifica.$inferSelect;

/** Notifiche dell'utente (RLS: solo le proprie), più recenti prima. */
export function notificheUtente(
  tx: Tx,
  utenteId: string,
  soloNonLette: boolean,
  limite = 100,
): Promise<RigaNotifica[]> {
  return tx
    .select()
    .from(notifica)
    .where(
      and(eq(notifica.utenteId, utenteId), soloNonLette ? isNull(notifica.lettaIl) : undefined),
    )
    .orderBy(desc(notifica.creataIl))
    .limit(limite);
}

export async function contaNonLette(tx: Tx, utenteId: string): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(notifica)
    .where(and(eq(notifica.utenteId, utenteId), isNull(notifica.lettaIl)));
  return r?.n ?? 0;
}

/** Segna come letta una notifica (o tutte con `id` nullo); restituisce quante. */
export async function segnaLette(tx: Tx, utenteId: string, id: string | null): Promise<number> {
  const righe = await tx
    .update(notifica)
    .set({ lettaIl: sql`now()` })
    .where(
      and(
        eq(notifica.utenteId, utenteId),
        isNull(notifica.lettaIl),
        id ? eq(notifica.id, id) : undefined,
      ),
    )
    .returning({ id: notifica.id });
  return righe.length;
}
