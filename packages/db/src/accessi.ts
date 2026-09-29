/** Query del modulo accessi usate dall'autenticazione (F-003). */
import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Db } from './client.js';
import { withUtente } from './contesto.js';
import { membership, membershipSede, utente } from './schema.js';

export interface MembershipAttiva {
  id: string;
  tenantId: string;
  ruolo: (typeof membership.ruolo.enumValues)[number];
  tutteLeSedi: boolean;
  validoAl: Date | null;
}

/**
 * Membership utilizzabili ora: stato `attivo` e dentro il periodo di validità (escluse quelle
 * invitate, sospese, revocate, scadute o non ancora iniziate). Passa dalla RLS con `withUtente`.
 */
export function membershipAttive(db: Db, utenteId: string): Promise<MembershipAttiva[]> {
  return withUtente(db, utenteId, (tx) =>
    tx
      .select({
        id: membership.id,
        tenantId: membership.tenantId,
        ruolo: membership.ruolo,
        tutteLeSedi: membership.tutteLeSedi,
        validoAl: membership.validoAl,
      })
      .from(membership)
      .where(and(eq(membership.utenteId, utenteId), attivaOra()))
      .orderBy(membership.creatoIl),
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
}

/**
 * Membership attiva dell'utente in un tenant, con l'ambito sedi (risoluzione di
 * `/t/:tenantId`, docs/04 "Contesto richiesta"). `null` se l'utente non è membro attivo.
 */
export function membershipNelTenant(
  db: Db,
  utenteId: string,
  tenantId: string,
): Promise<MembershipTenant | null> {
  return withUtente(db, utenteId, async (tx) => {
    const [m] = await tx
      .select({ id: membership.id, ruolo: membership.ruolo, tutteLeSedi: membership.tutteLeSedi })
      .from(membership)
      .where(
        and(eq(membership.utenteId, utenteId), eq(membership.tenantId, tenantId), attivaOra()),
      );
    if (!m) return null;
    if (m.tutteLeSedi) return { id: m.id, ruolo: m.ruolo, sedi: '*' };
    const righe = await tx
      .select({ sedeId: membershipSede.sedeId })
      .from(membershipSede)
      .where(eq(membershipSede.membershipId, m.id));
    return { id: m.id, ruolo: m.ruolo, sedi: righe.map((r) => r.sedeId) };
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
