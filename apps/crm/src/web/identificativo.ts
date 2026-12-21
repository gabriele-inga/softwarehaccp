/** Un UUID intero, senza niente prima o dopo: la sola forma in cui un'azienda sta negli indirizzi. */
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Legge un identificativo da un indirizzo. È l'unico controllo, usato dalla scheda, dal router, dal
 * registro e dal ritorno dopo l'accesso: ciò che non è un UUID non diventa mai una richiesta.
 */
export function leggiId(valore: unknown): string | undefined {
  return typeof valore === 'string' && ID.test(valore) ? valore : undefined;
}
