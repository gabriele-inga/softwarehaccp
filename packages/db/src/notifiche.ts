/**
 * Notifiche in-app (F-066, docs/09): l'evento scrive nell'outbox nella propria transazione; il
 * job `notifiche-smista` risolve i destinatari (ruoli o utenti indicati, membership attive e
 * valide, ambito di sede) e crea una notifica per utente, senza doppioni (utente + chiave).
 */
import { and, asc, desc, eq, isNull, lte, or, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import {
  impostazioneDigest,
  notifica,
  notificaInvio,
  notificaOutbox,
  preferenzaNotifica,
  regolaNotifica,
  scadenzaAvvisata,
} from './schema.js';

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
    // F-067: la regola di sede prevale su quella aziendale e sostituisce i ruoli predefiniti
    // dell'evento; gli utenti indicati dall'evento stesso (es. chi riceve una NC assegnata)
    // restano. Una regola disattivata o senza canale in-app non notifica qui.
    const regola = await regolaPer(tx, e.evento, e.sedeId);
    const predefiniti = e.destinatari as Destinatari;
    const d: Destinatari = regola
      ? {
          ruoli: regola.ruoli,
          utenti: [...new Set([...predefiniti.utenti, ...regola.utenti])],
          escludi: predefiniti.escludi,
        }
      : predefiniti;
    // F-071: canale email della regola (se l'utente non l'ha spento); senza in-app la notifica
    // si registra già letta, solo per la deduplica e l'invio.
    const email = regola?.canali.includes('email') === true;
    // F-094: canale push della regola (il worker lo consegna solo con la funzione Pro).
    const push = regola?.canali.includes('push') === true;
    const inApp = !regola || regola.canali.includes('in_app');
    if (regola && (!regola.attiva || (!inApp && !email && !push))) {
      await tx
        .update(notificaOutbox)
        .set({ elaborataIl: sql`now()` })
        .where(eq(notificaOutbox.id, e.id));
      continue;
    }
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
            lettaIl: inApp ? null : sql`now()`,
          })),
        )
        .onConflictDoNothing({ target: [notifica.utenteId, notifica.chiaveDedup] })
        .returning({ id: notifica.id, utenteId: notifica.utenteId });
      notifiche += inserite.length;
      for (const canale of [...(email ? ['email'] : []), ...(push ? ['push'] : [])]) {
        if (inserite.length === 0) break;
        const spente = new Set(
          (
            await tx
              .select({ utenteId: preferenzaNotifica.utenteId })
              .from(preferenzaNotifica)
              .where(
                and(
                  eq(preferenzaNotifica.evento, e.evento),
                  eq(preferenzaNotifica.canale, canale),
                  eq(preferenzaNotifica.attiva, false),
                ),
              )
          ).map((r) => r.utenteId),
        );
        const daInviare = inserite.filter((n) => !spente.has(n.utenteId));
        if (daInviare.length > 0) {
          await tx
            .insert(notificaInvio)
            .values(daInviare.map((n) => ({ tenantId: e.tenantId, notificaId: n.id, canale })));
        }
      }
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

export type RigaRegolaNotifica = typeof regolaNotifica.$inferSelect;

/** F-067: regola valida per evento e sede (quella di sede prevale sull'aziendale). */
export async function regolaPer(
  tx: Tx,
  evento: string,
  sedeId: string | null,
): Promise<RigaRegolaNotifica | null> {
  const righe = await tx
    .select()
    .from(regolaNotifica)
    .where(
      and(
        eq(regolaNotifica.evento, evento),
        sedeId
          ? or(isNull(regolaNotifica.sedeId), eq(regolaNotifica.sedeId, sedeId))
          : isNull(regolaNotifica.sedeId),
      ),
    );
  return righe.find((r) => r.sedeId !== null) ?? righe[0] ?? null;
}

export function elencoRegole(tx: Tx): Promise<RigaRegolaNotifica[]> {
  return tx.select().from(regolaNotifica).orderBy(asc(regolaNotifica.evento));
}

export async function leggiRegola(tx: Tx, id: string): Promise<RigaRegolaNotifica | null> {
  const [r] = await tx.select().from(regolaNotifica).where(eq(regolaNotifica.id, id));
  return r ?? null;
}

/** Crea o sostituisce la regola per (sede, evento). */
export async function salvaRegola(
  tx: Tx,
  d: Pick<
    RigaRegolaNotifica,
    'tenantId' | 'sedeId' | 'evento' | 'ruoli' | 'utenti' | 'canali' | 'anticipoMinuti' | 'attiva'
  >,
): Promise<RigaRegolaNotifica> {
  const [r] = await tx
    .insert(regolaNotifica)
    .values(d)
    .onConflictDoUpdate({
      target: [regolaNotifica.tenantId, regolaNotifica.sedeId, regolaNotifica.evento],
      set: {
        ruoli: d.ruoli,
        utenti: d.utenti,
        canali: d.canali,
        anticipoMinuti: d.anticipoMinuti,
        attiva: d.attiva,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning();
  if (!r) throw new Error('regola non salvata');
  return r;
}

export async function eliminaRegola(tx: Tx, id: string): Promise<void> {
  await tx.delete(regolaNotifica).where(eq(regolaNotifica.id, id));
}

/**
 * F-070: registra che la soglia di scadenza è stata avvisata; `false` se lo era già (in tal caso
 * non si accoda nulla).
 */
export async function segnaSogliaAvvisata(
  tx: Tx,
  d: {
    tenantId: string;
    entitaTipo:
      | 'documento'
      | 'attestato_formazione'
      | 'manutenzione_piano'
      | 'strumento_misura'
      | 'riesame_piano'
      | 'voce_campionamento'
      | 'fornitore_rivalutazione';
    entitaId: string;
    scadenza: string;
    soglia: 'in_scadenza' | 'scaduto';
  },
): Promise<boolean> {
  const righe = await tx
    .insert(scadenzaAvvisata)
    .values(d)
    .onConflictDoNothing()
    .returning({ id: scadenzaAvvisata.id });
  return righe.length > 0;
}

/** F-071: tentativi massimi di un invio email e attesa (minuti) prima del tentativo n+1. */
export const TENTATIVI_INVIO_MAX = 5;
export const attesaTentativoMinuti = (tentativo: number) => 2 ** (tentativo - 1);

/**
 * F-071: invii in coda e dovuti di un canale (email; push da F-094), con i dati della notifica
 * (bloccati per questo giro).
 */
export function inviiDaFare(
  tx: Tx,
  adesso: Date,
  limite = 100,
  canale: 'email' | 'push' = 'email',
) {
  return tx
    .select({
      id: notificaInvio.id,
      tentativi: notificaInvio.tentativi,
      utenteId: notifica.utenteId,
      titolo: notifica.titolo,
      corpo: notifica.corpo,
      link: notifica.link,
    })
    .from(notificaInvio)
    .innerJoin(notifica, eq(notifica.id, notificaInvio.notificaId))
    .where(
      and(
        eq(notificaInvio.canale, canale),
        eq(notificaInvio.stato, 'in_coda'),
        lte(notificaInvio.prossimoTentativo, adesso),
      ),
    )
    .orderBy(notificaInvio.prossimoTentativo)
    .limit(limite)
    .for('update', { of: notificaInvio, skipLocked: true });
}

/** Esito di un tentativo: inviata, annullata (destinatario non attivo) o errore con backoff. */
export async function esitoInvio(
  tx: Tx,
  invio: { id: string; tentativi: number },
  esito: { tipo: 'inviata' } | { tipo: 'annullata' } | { tipo: 'errore'; errore: string },
  adesso: Date,
): Promise<void> {
  if (esito.tipo !== 'errore') {
    await tx
      .update(notificaInvio)
      .set({
        stato: esito.tipo,
        tentativi: invio.tentativi + 1,
        inviataIl: esito.tipo === 'inviata' ? adesso : null,
      })
      .where(eq(notificaInvio.id, invio.id));
    return;
  }
  const tentativi = invio.tentativi + 1;
  await tx
    .update(notificaInvio)
    .set({
      tentativi,
      errore: esito.errore.slice(0, 500),
      stato: tentativi >= TENTATIVI_INVIO_MAX ? 'fallita' : 'in_coda',
      prossimoTentativo: new Date(adesso.getTime() + attesaTentativoMinuti(tentativi) * 60_000),
    })
    .where(eq(notificaInvio.id, invio.id));
}

export type RigaPreferenza = typeof preferenzaNotifica.$inferSelect;
export type RigaDigest = typeof impostazioneDigest.$inferSelect;

/** F-071: preferenze dell'utente del contesto (`withUtente`). */
export function preferenzeUtente(tx: Tx, utenteId: string): Promise<RigaPreferenza[]> {
  return tx.select().from(preferenzaNotifica).where(eq(preferenzaNotifica.utenteId, utenteId));
}

/** Sostituisce le preferenze dell'utente (solo le eccezioni al comportamento predefinito). */
export async function salvaPreferenze(
  tx: Tx,
  utenteId: string,
  voci: readonly { evento: string; canale: 'email' | 'digest' | 'push'; attiva: boolean }[],
): Promise<void> {
  await tx.delete(preferenzaNotifica).where(eq(preferenzaNotifica.utenteId, utenteId));
  if (voci.length > 0)
    await tx.insert(preferenzaNotifica).values(voci.map((v) => ({ ...v, utenteId })));
}

export async function leggiDigest(tx: Tx, utenteId: string): Promise<RigaDigest | null> {
  const [r] = await tx
    .select()
    .from(impostazioneDigest)
    .where(eq(impostazioneDigest.utenteId, utenteId));
  return r ?? null;
}

/** Crea o aggiorna le impostazioni del digest (il token si genera alla creazione). */
export async function salvaDigest(
  tx: Tx,
  utenteId: string,
  d: { attivo?: boolean; ora: number; ultimoInvio?: string },
): Promise<RigaDigest> {
  const [r] = await tx
    .insert(impostazioneDigest)
    .values({ utenteId, ...d })
    .onConflictDoUpdate({
      target: impostazioneDigest.utenteId,
      set: {
        ...(d.attivo === undefined ? {} : { attivo: d.attivo }),
        ...(d.ultimoInvio === undefined ? {} : { ultimoInvio: d.ultimoInvio }),
        ora: d.ora,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning();
  if (!r) throw new Error('impostazioni del digest non salvate');
  return r;
}

/** Impostazioni del digest di tutti gli utenti che ne hanno una (contesto di sistema). */
export function impostazioniDigest(tx: Tx): Promise<RigaDigest[]> {
  return tx.select().from(impostazioneDigest);
}

export interface NotificaDigest {
  id: string;
  utenteId: string;
  tenantId: string;
  azienda: string;
  titolo: string;
  creataIl: Date;
}

/** F-071: notifiche candidate al digest di tutti gli utenti (solo contesto di sistema). */
export async function notificheDigestCandidate(tx: Tx): Promise<NotificaDigest[]> {
  const righe = await tx.execute<{
    id: string;
    utente_id: string;
    tenant_id: string;
    azienda: string;
    titolo: string;
    creata_il: string | Date;
  }>(sql`select * from notifiche_digest_candidate()`);
  return [...righe].map((r) => ({
    id: r.id,
    utenteId: r.utente_id,
    tenantId: r.tenant_id,
    azienda: r.azienda,
    titolo: r.titolo,
    creataIl: new Date(r.creata_il),
  }));
}

export async function segnaInDigest(tx: Tx, utenteId: string, ids: readonly string[]) {
  await tx.execute(
    sql`select segna_notifiche_in_digest(${utenteId}::uuid, ${`{${ids.join(',')}}`}::uuid[])`,
  );
}

/** Link di disiscrizione dal digest (rotta pubblica, nessun contesto). */
export async function disiscriviDigest(db: Db, token: string): Promise<boolean> {
  const [r] = await db.execute<{ ok: boolean }>(sql`select disiscrivi_digest(${token}) as ok`);
  return r?.ok === true;
}
