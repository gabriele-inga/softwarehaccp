/**
 * F-343: i pochi mattoni di crittografia del CRM, tutti di `node:crypto` (docs/12-crm.md §6.3,
 * §6.5): numeri casuali, SHA-256, HMAC-SHA-256 con etichetta di scopo, AES-256-GCM.
 * Niente di scritto a mano: qui si scelgono solo formati e parametri.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/** 32 byte casuali (256 bit) in base64url: token di sessione, sfida, attivazione. */
export function tokenCasuale(): string {
  return randomBytes(32).toString('base64url');
}

/** Un token ben formato (43 caratteri base64url)? Evita di cercare nel database stringhe a caso. */
export const eToken = (v: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(v);

export function sha256(testo: string): string {
  return createHash('sha256').update(testo, 'utf8').digest('hex');
}

/**
 * Scopi degli HMAC fatti con `CRM_SEGRETO`: ognuno ha la sua etichetta, così un valore calcolato
 * per uno scopo non vale in un altro (C-6).
 */
export const SCOPI_HMAC = {
  codiceRecupero: 'crm:codice-recupero:v1',
  bloccoAccesso: 'crm:blocco-accesso:v1',
  improntaRegistro: 'crm:registro-email:v1',
} as const;
export type ScopoHmac = keyof typeof SCOPI_HMAC;

/** HMAC-SHA-256 (esadecimale) di `valore` per uno scopo preciso. */
export function impronta(segreto: string, scopo: ScopoHmac, valore: string): string {
  return createHmac('sha256', segreto)
    .update(SCOPI_HMAC[scopo], 'utf8')
    .update('\0')
    .update(valore, 'utf8')
    .digest('hex');
}

/** Confronto a tempo costante di due stringhe (di solito impronte esadecimali). */
export function uguali(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

const VERSIONE = 'v1';

/**
 * Cifra con AES-256-GCM. Vettore casuale di 12 byte a ogni cifratura; `associato` (l'id
 * dell'operatore) lega il testo cifrato alla sua riga: copiato su un'altra non si apre.
 * Formato imposto dal database: `v1.<vettore>.<etichetta>.<cifrato>`, in base64url.
 */
export function cifra(chiave: Buffer, chiaro: string, associato: string): string {
  if (chiave.length !== 32) throw new Error('La chiave dei segreti deve essere di 32 byte');
  const vettore = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chiave, vettore);
  c.setAAD(Buffer.from(associato, 'utf8'));
  const cifrato = Buffer.concat([c.update(chiaro, 'utf8'), c.final()]);
  return [VERSIONE, vettore, c.getAuthTag(), cifrato]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

/** Apre un valore di `cifra`. Lancia se è stato alterato, spostato o cifrato con un'altra chiave. */
export function decifra(chiave: Buffer, valore: string, associato: string): string {
  const [versione, vettore, etichetta, cifrato] = valore.split('.');
  if (versione !== VERSIONE || !vettore || !etichetta || !cifrato) {
    throw new Error('Segreto cifrato in un formato non previsto');
  }
  const d = createDecipheriv('aes-256-gcm', chiave, Buffer.from(vettore, 'base64url'), {
    authTagLength: 16,
  });
  d.setAAD(Buffer.from(associato, 'utf8'));
  d.setAuthTag(Buffer.from(etichetta, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(cifrato, 'base64url')), d.final()]).toString('utf8');
}
