/**
 * Collaudo M-11: controlli dell'invito prima dell'invio, con le stesse regole dell'api
 * (`schemaNuovoInvito` e la rotta `POST /inviti`), per mostrare il messaggio sul campo invece
 * dell'errore generico del server.
 */
import { schemaNuovoInvito, VALIDITA_LINK_ORE } from '@haccp/shared';

/** Errore del campo email: vuoto o scritto male; `null` se va bene. */
export function erroreEmailInvito(email: string): 'emailObbligatoria' | 'emailNonValida' | null {
  if (!email.trim()) return 'emailObbligatoria';
  return schemaNuovoInvito.shape.email.safeParse(email.trim()).success ? null : 'emailNonValida';
}

/** Fine dell'accesso dell'Auditor: fino alla fine del giorno scelto (ora locale). */
export const fineGiorno = (giorno: string) => new Date(`${giorno}T23:59:00`);

const aaaammgg = (d: Date) =>
  `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Primo giorno ammesso per la fine dell'accesso: l'api la vuole dopo la scadenza del link
 * d'invito (`VALIDITA_LINK_ORE.invito`), altrimenti risponde 422 `SCADENZA_NON_VALIDA`.
 */
export function primoGiornoFineAccesso(adesso = new Date()): string {
  const limite = adesso.getTime() + VALIDITA_LINK_ORE.invito * 3_600_000;
  const giorno = aaaammgg(new Date(limite));
  if (fineGiorno(giorno).getTime() > limite) return giorno;
  const dopo = new Date(limite);
  dopo.setDate(dopo.getDate() + 1);
  return aaaammgg(dopo);
}

/** Errore del campo «Accesso valido fino al» (solo per l'Auditor); `null` se va bene. */
export function erroreFineAccesso(
  giorno: string,
  adesso = new Date(),
): 'fineObbligatoria' | 'fineTroppoVicina' | null {
  if (!giorno) return 'fineObbligatoria';
  const fine = fineGiorno(giorno).getTime();
  if (Number.isNaN(fine)) return 'fineObbligatoria';
  return fine > adesso.getTime() + VALIDITA_LINK_ORE.invito * 3_600_000 ? null : 'fineTroppoVicina';
}
