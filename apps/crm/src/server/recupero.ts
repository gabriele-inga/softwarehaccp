/**
 * F-343: codici di recupero (docs/12-crm.md §6.3, S-09). Dieci, da 16 caratteri (80 bit),
 * mostrati una volta. Nel database solo l'HMAC con etichetta di scopo: per valori casuali di
 * 80 bit un hash lento non aggiunge difesa.
 */
import { randomInt } from 'node:crypto';
import { impronta } from './cripto.js';

export const NUMERO_CODICI_RECUPERO = 10;
/** 32 simboli (5 bit l'uno), senza quelli che si confondono con una cifra: I e O. */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SIMBOLI = 16;

function simbolo(): string {
  // `randomInt` è uniforme: nessuno scarto da modulo.
  return ALFABETO.charAt(randomInt(ALFABETO.length));
}

/** Un codice nuovo, scritto a gruppi di quattro: `ABCD-EFGH-JKMN-PQRS`. */
export function nuovoCodiceRecupero(): string {
  let grezzo = '';
  for (let i = 0; i < SIMBOLI; i++) grezzo += simbolo();
  return grezzo.replace(/(.{4})(?=.)/g, '$1-');
}

export function nuoviCodiciRecupero(): string[] {
  const codici = new Set<string>();
  while (codici.size < NUMERO_CODICI_RECUPERO) codici.add(nuovoCodiceRecupero());
  return [...codici];
}

/** Come lo scrive chi lo digita: maiuscole, senza spazi né trattini. */
export function normalizzaCodiceRecupero(digitato: string): string {
  return digitato.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const eCodiceRecupero = (normalizzato: string): boolean =>
  normalizzato.length === SIMBOLI && [...normalizzato].every((c) => ALFABETO.includes(c));

/** Ciò che si salva e si cerca nel database. */
export function improntaCodiceRecupero(segreto: string, digitato: string): string {
  return impronta(segreto, 'codiceRecupero', normalizzaCodiceRecupero(digitato));
}
