/**
 * F-343, L-20: quanto si aspetta un blocco del database in accesso e conferme. Se una transazione
 * resta ferma con un blocco in mano, chi è in fila occupa le poche connessioni del servizio: senza
 * questo limite le terrebbe per tutto `statement_timeout`, e si fermerebbero anche gli altri.
 */
import type { Sql } from './contesto.js';

/** Codice di PostgreSQL quando il tempo finisce (`lock_not_available`). */
export const BLOCCO_NON_OTTENUTO = '55P03';
/**
 * Istruzione annullata (`query_canceled`): troppo lenta (`statement_timeout`), oppure in attesa di
 * un blocco. Chi è in fila su una riga può aspettare due volte nella stessa istruzione, il turno e
 * la riga: se il tempo finisce fra le due, PostgreSQL non risponde 55P03 ma questo.
 */
export const ISTRUZIONE_ANNULLATA = '57014';

/**
 * Prima istruzione della transazione: vale per ogni blocco preso fino alla sua fine. I 3 secondi
 * contano per ogni attesa: su una riga contesa da molti possono essere due, il turno e la riga.
 */
export async function limitaAttesa(tx: Sql): Promise<void> {
  await tx`select pg_catalog.set_config('lock_timeout', '3s', true)`;
}
