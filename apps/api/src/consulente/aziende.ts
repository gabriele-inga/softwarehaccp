/**
 * F-430/F-431: le aziende in cui si è Consulente e il calcolo in parallelo per azienda, comuni a
 * «I miei clienti» e allo scadenziario.
 */
import { membershipAttive, membershipNelTenant, type Db, type MembershipTenant } from '@haccp/db';

/** Aziende elaborate insieme: il pool del database ha 10 connessioni (`packages/db/src/client.ts`). */
export const PARALLELE = 4;

/** `fn` su ogni voce, al massimo `limite` alla volta; i risultati nell'ordine delle voci. */
export async function inParallelo<V, R>(
  voci: readonly V[],
  limite: number,
  fn: (voce: V) => Promise<R>,
): Promise<R[]> {
  const esiti: R[] = [];
  let prossima = 0;
  const lavora = async () => {
    while (prossima < voci.length) {
      const i = prossima++;
      esiti[i] = await fn(voci[i] as V);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, voci.length) }, lavora));
  return esiti;
}

export interface AziendaConsulente {
  tenantId: string;
  ragioneSociale: string;
  ambito: MembershipTenant;
}

/**
 * Le aziende attive (non disdette) in cui l'utente è Consulente, con l'ambito della membership
 * (sedi e override dei permessi) letto come fa `/t/:tenantId`.
 */
export async function aziendeDaConsulente(db: Db, utenteId: string): Promise<AziendaConsulente[]> {
  const proprie = (await membershipAttive(db, utenteId)).filter(
    (m) => m.ruolo === 'consulente' && m.statoTenant !== 'disdetto',
  );
  const ambiti = await inParallelo(proprie, PARALLELE, (m) =>
    membershipNelTenant(db, utenteId, m.tenantId),
  );
  return proprie.flatMap((m, i) => {
    const ambito = ambiti[i];
    return ambito?.ruolo === 'consulente' && ambito.statoTenant !== 'disdetto'
      ? [{ tenantId: m.tenantId, ragioneSociale: m.ragioneSociale, ambito }]
      : [];
  });
}
