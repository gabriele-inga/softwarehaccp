/** Query del modulo accessi usate dall'autenticazione (F-003). */
import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Db } from './client.js';
import { withUtente } from './contesto.js';
import { membership, utente } from './schema.js';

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
      .where(
        and(
          eq(membership.utenteId, utenteId),
          eq(membership.stato, 'attivo'),
          lte(membership.validoDal, sql`now()`),
          or(isNull(membership.validoAl), gt(membership.validoAl, sql`now()`)),
        ),
      )
      .orderBy(membership.creatoIl),
  );
}

/** `true` solo se l'utente esiste ed è `attivo` (non disattivato né pseudonimizzato). */
export async function utenteAttivo(db: Db, utenteId: string): Promise<boolean> {
  const [riga] = await db
    .select({ stato: utente.stato })
    .from(utente)
    .where(eq(utente.id, utenteId));
  return riga?.stato === 'attivo';
}
