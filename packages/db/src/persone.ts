/** Persone dell'azienda e inviti (F-020): query dentro `withTenant` (RLS tenant). */
import { and, asc, eq, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import { invito, membership, membershipSede, utente } from './schema.js';

export type RigaMembership = typeof membership.$inferSelect;
export type RigaInvito = typeof invito.$inferSelect;
type Ruolo = RigaMembership['ruolo'];

export interface Membro extends RigaMembership {
  nome: string | null;
  cognome: string | null;
  email: string;
  sedi: string[];
}

/** Membri del tenant con dati della persona e sedi assegnate. */
export async function elencoMembri(tx: Tx, tenantId: string): Promise<Membro[]> {
  const righe = await tx
    .select({ m: membership, nome: utente.nome, cognome: utente.cognome, email: utente.email })
    .from(membership)
    .innerJoin(utente, eq(utente.id, membership.utenteId))
    .where(eq(membership.tenantId, tenantId))
    .orderBy(asc(utente.nome), asc(utente.email));
  const sedi = righe.length
    ? await tx
        .select()
        .from(membershipSede)
        .where(
          inArray(
            membershipSede.membershipId,
            righe.map((r) => r.m.id),
          ),
        )
    : [];
  return righe.map((r) => ({
    ...r.m,
    nome: r.nome,
    cognome: r.cognome,
    email: r.email,
    sedi: sedi.filter((s) => s.membershipId === r.m.id).map((s) => s.sedeId),
  }));
}

export async function leggiMembro(tx: Tx, tenantId: string, id: string): Promise<Membro | null> {
  return (await elencoMembri(tx, tenantId)).find((m) => m.id === id) ?? null;
}

export async function contaAdminAttivi(tx: Tx, tenantId: string): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(membership)
    .where(
      and(
        eq(membership.tenantId, tenantId),
        eq(membership.ruolo, 'admin'),
        eq(membership.stato, 'attivo'),
      ),
    );
  return r?.n ?? 0;
}

/** Sostituisce le sedi assegnate a una membership. */
export async function impostaSedi(
  tx: Tx,
  tenantId: string,
  membershipId: string,
  sedi: readonly string[],
): Promise<void> {
  await tx.delete(membershipSede).where(eq(membershipSede.membershipId, membershipId));
  if (sedi.length > 0) {
    await tx
      .insert(membershipSede)
      .values(sedi.map((sedeId) => ({ tenantId, membershipId, sedeId })));
  }
}

export async function modificaMembership(
  tx: Tx,
  id: string,
  campi: {
    ruolo?: Ruolo;
    tutteLeSedi?: boolean;
    stato?: RigaMembership['stato'];
    validoAl?: Date | null;
  },
): Promise<void> {
  await tx
    .update(membership)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(membership.id, id));
}

/** Membro attivo del tenant con quell'email (per non invitare due volte la stessa persona). */
export async function membroAttivoConEmail(
  tx: Tx,
  tenantId: string,
  email: string,
): Promise<boolean> {
  const [r] = await tx
    .select({ id: membership.id })
    .from(membership)
    .innerJoin(utente, eq(utente.id, membership.utenteId))
    .where(
      and(
        eq(membership.tenantId, tenantId),
        eq(membership.stato, 'attivo'),
        sql`${utente.email} = ${email}::citext`,
      ),
    );
  return r !== undefined;
}

/** Inviti in attesa (non accettati né revocati), dal più recente. */
export function invitiInAttesa(tx: Tx): Promise<RigaInvito[]> {
  return tx
    .select()
    .from(invito)
    .where(and(isNull(invito.accettatoIl), isNull(invito.revocatoIl)))
    .orderBy(sql`${invito.creatoIl} desc`);
}

/** Nuovo invito; revoca quelli ancora in attesa per la stessa email. */
export async function creaInvito(
  tx: Tx,
  riga: Omit<typeof invito.$inferInsert, 'id' | 'creatoIl'> & { id?: string },
): Promise<RigaInvito> {
  // F-401: due inviti contemporanei alla stessa email passano uno alla volta, così il secondo
  // revoca il primo invece di lasciarne due in attesa.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('invito:' || app_tenant_id()::text || ':' || lower(${riga.email}), 0))`,
  );
  await tx
    .update(invito)
    .set({ revocatoIl: sql`now()` })
    .where(
      and(
        sql`${invito.email} = ${riga.email}::citext`,
        isNull(invito.accettatoIl),
        isNull(invito.revocatoIl),
      ),
    );
  const [r] = await tx.insert(invito).values(riga).returning();
  if (!r) throw new Error('invito non creato');
  return r;
}

export async function leggiInvito(tx: Tx, id: string): Promise<RigaInvito | null> {
  const [r] = await tx.select().from(invito).where(eq(invito.id, id));
  return r ?? null;
}

export async function revocaInvito(tx: Tx, id: string): Promise<boolean> {
  const r = await tx
    .update(invito)
    .set({ revocatoIl: sql`now()` })
    .where(and(eq(invito.id, id), isNull(invito.accettatoIl), isNull(invito.revocatoIl)))
    .returning({ id: invito.id });
  return r.length > 0;
}

export interface InvitoPubblico {
  id: string;
  tenantId: string;
  email: string;
  ruolo: string;
  scadeIl: Date;
  accettatoIl: Date | null;
  revocatoIl: Date | null;
  ragioneSociale: string;
}

/** Invito dal token (hash), senza contesto aziendale: funzione SECURITY DEFINER dedicata. */
export async function invitoPerToken(db: Db, hash: string): Promise<InvitoPubblico | null> {
  const [r] = await db.execute<{
    id: string;
    tenant_id: string;
    email: string;
    ruolo: string;
    scade_il: string | Date;
    accettato_il: string | Date | null;
    revocato_il: string | Date | null;
    ragione_sociale: string;
  }>(sql`select * from invito_per_token(${hash})`);
  if (!r) return null;
  const data = (v: string | Date | null) => (v === null ? null : new Date(v));
  return {
    id: r.id,
    tenantId: r.tenant_id,
    email: r.email,
    ruolo: r.ruolo,
    scadeIl: new Date(r.scade_il),
    accettatoIl: data(r.accettato_il),
    revocatoIl: data(r.revocato_il),
    ragioneSociale: r.ragione_sociale,
  };
}

/**
 * Accetta l'invito nel suo tenant: membership attiva (riattivata se c'era), sedi dell'invito,
 * invito segnato come accettato. `false` se nel frattempo è stato accettato o revocato.
 */
export async function accettaInvito(
  tx: Tx,
  inv: RigaInvito,
  utenteId: string,
): Promise<{ membershipId: string } | null> {
  const segnato = await tx
    .update(invito)
    .set({ accettatoIl: sql`now()`, accettatoDa: utenteId })
    .where(and(eq(invito.id, inv.id), isNull(invito.accettatoIl), isNull(invito.revocatoIl)))
    .returning({ id: invito.id });
  if (segnato.length === 0) return null;
  const [m] = await tx
    .insert(membership)
    .values({
      utenteId,
      tenantId: inv.tenantId,
      ruolo: inv.ruolo,
      stato: 'attivo',
      tutteLeSedi: inv.tutteLeSedi,
      invitatoDa: inv.invitatoDa,
      validoAl: inv.validoAl,
    })
    .onConflictDoUpdate({
      target: [membership.utenteId, membership.tenantId],
      set: {
        ruolo: inv.ruolo,
        stato: 'attivo',
        tutteLeSedi: inv.tutteLeSedi,
        invitatoDa: inv.invitatoDa,
        // F-024: accesso a scadenza (Auditor); per gli altri ruoli torna senza scadenza.
        validoDal: sql`now()`,
        validoAl: inv.validoAl,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning({ id: membership.id });
  if (!m) throw new Error('membership non creata');
  await impostaSedi(tx, inv.tenantId, m.id, inv.tutteLeSedi ? [] : inv.sedi);
  return { membershipId: m.id };
}

/**
 * F-024: membership attive del tenant del contesto con l'accesso scaduto ⇒ `sospeso`.
 * Restituisce le membership sospese.
 */
export async function sospendiAccessiScaduti(
  tx: Tx,
): Promise<{ id: string; utenteId: string; ruolo: string }[]> {
  return tx
    .update(membership)
    .set({ stato: 'sospeso', aggiornatoIl: sql`now()` })
    .where(
      and(
        eq(membership.stato, 'attivo'),
        isNotNull(membership.validoAl),
        lte(membership.validoAl, sql`now()`),
      ),
    )
    .returning({ id: membership.id, utenteId: membership.utenteId, ruolo: membership.ruolo });
}
