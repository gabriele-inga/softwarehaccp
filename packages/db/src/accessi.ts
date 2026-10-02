/** Query del modulo accessi usate dall'autenticazione (F-003). */
import { and, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import { withUtente } from './contesto.js';
import {
  dueFattori,
  membership,
  membershipSede,
  permessoOverride,
  tenant,
  utente,
} from './schema.js';

export interface MembershipAttiva {
  id: string;
  tenantId: string;
  /** F-119: dati dell'azienda per il selettore (letti con la policy `tenant_membro`). */
  ragioneSociale: string;
  statoTenant: (typeof tenant.stato.enumValues)[number];
  ruolo: (typeof membership.ruolo.enumValues)[number];
  tutteLeSedi: boolean;
  validoAl: Date | null;
}

/**
 * Membership utilizzabili ora: stato `attivo` e dentro il periodo di validità (escluse quelle
 * invitate, sospese, revocate, scadute o non ancora iniziate), in aziende non disdette, con
 * ragione sociale e stato dell'azienda (F-119). Passa dalla RLS con `withUtente`: di `tenant` si
 * vedono solo le aziende con una membership attiva dell'utente (`tenant_membro`).
 */
export function membershipAttive(db: Db, utenteId: string): Promise<MembershipAttiva[]> {
  return withUtente(db, utenteId, (tx) =>
    tx
      .select({
        id: membership.id,
        tenantId: membership.tenantId,
        ragioneSociale: tenant.ragioneSociale,
        statoTenant: tenant.stato,
        ruolo: membership.ruolo,
        tutteLeSedi: membership.tutteLeSedi,
        validoAl: membership.validoAl,
      })
      .from(membership)
      .innerJoin(tenant, eq(tenant.id, membership.tenantId))
      // Un'azienda disdetta non esiste più per l'applicazione (come in `/t/:tenantId`, 404).
      .where(and(eq(membership.utenteId, utenteId), attivaOra(), ne(tenant.stato, 'disdetto')))
      .orderBy(tenant.ragioneSociale, membership.creatoIl),
  );
}

function attivaOra() {
  return and(
    eq(membership.stato, 'attivo'),
    lte(membership.validoDal, sql`now()`),
    or(isNull(membership.validoAl), gt(membership.validoAl, sql`now()`)),
  );
}

export interface MembershipTenant {
  id: string;
  ruolo: MembershipAttiva['ruolo'];
  /** `'*'` se `tutte_le_sedi`, altrimenti le sedi di `membership_sede` (anche nessuna). */
  sedi: string[] | '*';
  /** Stato del tenant: l'api decide accesso (`disdetto`) e sola lettura (`sospeso`). */
  statoTenant: (typeof tenant.stato.enumValues)[number];
  /** F-013: piano e eccezioni per azienda (validati dall'api con `@haccp/shared`). */
  piano: string;
  featureFlags: unknown;
  /** F-021: override dei permessi della membership (validati dall'api con `@haccp/shared`). */
  override: {
    sedeId: string | null;
    funzionalita: string;
    livello: string;
    approvazione: boolean;
  }[];
}

/**
 * Membership attiva dell'utente in un tenant, con l'ambito sedi e lo stato del tenant
 * (risoluzione di `/t/:tenantId`, docs/04 "Contesto richiesta"). `null` se l'utente non è
 * membro attivo. Lo stato arriva dalla stessa query della membership (policy `tenant_membro`).
 */
export function membershipNelTenant(
  db: Db,
  utenteId: string,
  tenantId: string,
): Promise<MembershipTenant | null> {
  return withUtente(db, utenteId, async (tx) => {
    const [m] = await tx
      .select({
        id: membership.id,
        ruolo: membership.ruolo,
        tutteLeSedi: membership.tutteLeSedi,
        statoTenant: tenant.stato,
        piano: tenant.piano,
        featureFlags: tenant.featureFlags,
      })
      .from(membership)
      .innerJoin(tenant, eq(tenant.id, membership.tenantId))
      .where(
        and(eq(membership.utenteId, utenteId), eq(membership.tenantId, tenantId), attivaOra()),
      );
    if (!m) return null;
    const override = await tx
      .select({
        sedeId: permessoOverride.sedeId,
        funzionalita: permessoOverride.funzionalita,
        livello: permessoOverride.livello,
        approvazione: permessoOverride.approvazione,
      })
      .from(permessoOverride)
      .where(eq(permessoOverride.membershipId, m.id));
    const base = {
      id: m.id,
      ruolo: m.ruolo,
      statoTenant: m.statoTenant,
      piano: m.piano,
      featureFlags: m.featureFlags,
      override,
    };
    if (m.tutteLeSedi) return { ...base, sedi: '*' };
    const righe = await tx
      .select({ sedeId: membershipSede.sedeId })
      .from(membershipSede)
      .where(eq(membershipSede.membershipId, m.id));
    return { ...base, sedi: righe.map((r) => r.sedeId) };
  });
}

/** `true` solo se l'utente esiste ed è `attivo` (non disattivato né pseudonimizzato). */
export async function utenteAttivo(db: Db, utenteId: string): Promise<boolean> {
  const [riga] = await db
    .select({ stato: utente.stato })
    .from(utente)
    .where(eq(utente.id, utenteId));
  return riga?.stato === 'attivo';
}

/**
 * Indirizzo email di un utente **attivo**, letto al momento dell'invio di un'email (F-009);
 * `null` se l'utente non esiste o non è attivo. Tabella globale senza RLS (docs/04).
 */
export async function emailUtenteAttivo(db: Db, utenteId: string): Promise<string | null> {
  const [riga] = await db
    .select({ email: utente.email, stato: utente.stato })
    .from(utente)
    .where(eq(utente.id, utenteId));
  return riga?.stato === 'attivo' ? riga.email : null;
}

/**
 * F-011: la 2FA è `richiesta` se l'utente ha una membership attiva con uno dei `ruoli` in almeno
 * un tenant, `attiva` se l'attivazione è stata confermata. Una sola transazione `withUtente`.
 */
export function statoDueFattori(
  db: Db,
  utenteId: string,
  ruoli: readonly MembershipAttiva['ruolo'][],
): Promise<{ richiesta: boolean; attiva: boolean }> {
  return withUtente(db, utenteId, async (tx) => {
    const [conRuolo] = await tx
      .select({ id: membership.id })
      .from(membership)
      .where(
        and(eq(membership.utenteId, utenteId), inArray(membership.ruolo, [...ruoli]), attivaOra()),
      )
      .limit(1);
    const [df] = await tx
      .select({ attivataIl: dueFattori.attivataIl })
      .from(dueFattori)
      .where(eq(dueFattori.utenteId, utenteId));
    return { richiesta: conRuolo !== undefined, attiva: Boolean(df?.attivataIl) };
  });
}

/** F-080: eventi di accesso dell'utente del contesto (`withUtente`), dal più vecchio. */
export async function accessiPropri(tx: Tx) {
  const righe = await tx.execute<{
    il: string | Date;
    azione: string;
    ip: string | null;
    user_agent: string | null;
  }>(sql`select * from accessi_propri()`);
  return [...righe].map((r) => ({
    il: new Date(r.il).toISOString(),
    azione: r.azione,
    ip: r.ip,
    userAgent: r.user_agent,
  }));
}

/** F-080: dati dell'account (nessun segreto: le credenziali stanno in altre tabelle). */
export async function datiAccount(db: Db, utenteId: string) {
  const [r] = await db
    .select({
      id: utente.id,
      email: utente.email,
      nome: utente.nome,
      cognome: utente.cognome,
      emailVerificata: utente.emailVerificata,
      creatoIl: utente.creatoIl,
    })
    .from(utente)
    .where(eq(utente.id, utenteId));
  return r ?? null;
}

export interface AccessoOperatore {
  il: string;
  azione: string;
  email: string | null;
  utenteId: string | null;
  ip: string | null;
  userAgent: string | null;
  operatore: string | null;
}

/**
 * F-124: tutti gli eventi di accesso di un indirizzo (anche falliti), dal più recente; solo per
 * l'operatore della piattaforma (contesto di sistema `withUtente(db, UTENTE_SISTEMA, …)`).
 */
export async function accessiOperatore(
  tx: Tx,
  email: string,
  limite: number,
): Promise<AccessoOperatore[]> {
  const righe = await tx.execute<{
    il: string | Date;
    azione: string;
    email: string | null;
    utente_id: string | null;
    ip: string | null;
    user_agent: string | null;
    operatore: string | null;
  }>(sql`select * from accessi_operatore(${email}, ${limite})`);
  return [...righe].map((r) => ({
    il: new Date(r.il).toISOString(),
    azione: r.azione,
    email: r.email,
    utenteId: r.utente_id,
    ip: r.ip,
    userAgent: r.user_agent,
    operatore: r.operatore,
  }));
}
