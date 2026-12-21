/**
 * F-353: testo da scrivere per confermare un cambio. Il nome lo sceglie il cliente e può contenere
 * caratteri che non si vedono: confrontato così com'è, nessuno riuscirebbe a riscriverlo e
 * quell'azienda non si potrebbe più sospendere.
 */

/** Spazi, a capo, tabulazioni e il segno braille vuoto, che a schermo è uno spazio. */
const COME_SPAZIO = /[\t\n\v\f\r\u0085\u2028\u2029\u2800]/gu;
const NON_SI_VEDONO = /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** Stessa pulizia per il nome vero e per quello scritto. Maiuscole e punteggiatura restano. */
export const pulisciNome = (t: string): string =>
  t
    .replace(COME_SPAZIO, ' ')
    .replace(NON_SI_VEDONO, '')
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .trim();

/** Il nome pulito; senza lettere né cifre, le prime 8 dell'identificativo. */
export function nomeConferma(a: { aziendaId: string; ragioneSociale: string }): string {
  const nome = pulisciNome(a.ragioneSociale);
  return /[\p{L}\p{N}]/u.test(nome) ? nome : a.aziendaId.slice(0, 8);
}
