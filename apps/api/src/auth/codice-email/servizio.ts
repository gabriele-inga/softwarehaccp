/**
 * Verifica in due passaggi con codice via email (F-236): codice monouso, suo hash legato alla
 * sfida e cookie della sfida. Nel DB e nei log non finisce mai il codice in chiaro: viaggia solo
 * nel job dell'email (come i token dei link di F-010) e nell'email stessa.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { CODICE_EMAIL } from '@haccp/shared';
import type { FastifyRequest } from 'fastify';

export const DURATA_SFIDA_SECONDI = CODICE_EMAIL.durataSfidaMinuti * 60;

const COOKIE_SFIDA = '__Secure-haccp.codice_email';
/** Il cookie arriva solo alle rotte del codice (verifica e reinvio). */
const PERCORSO_COOKIE = '/api/v1/auth/codice';

export function nuovoTokenSfida(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

/** Nel DB solo l'hash del token del cookie: un dump non basta a completare un login. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

export function cookieSfida(token: string): string {
  return `${COOKIE_SFIDA}=${token}; Max-Age=${String(DURATA_SFIDA_SECONDI)}; Path=${PERCORSO_COOKIE}; HttpOnly; Secure; SameSite=Lax`;
}

export const COOKIE_SFIDA_SCADUTO = `${COOKIE_SFIDA}=; Max-Age=0; Path=${PERCORSO_COOKIE}; HttpOnly; Secure; SameSite=Lax`;

export function leggiCookieSfida(req: FastifyRequest): string | null {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [nome, ...valore] = parte.trim().split('=');
    if (nome === COOKIE_SFIDA) {
      const v = valore.join('=');
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
}

/** Codice numerico casuale (CSPRNG), con gli zeri iniziali. */
export function generaCodice(): string {
  return String(randomInt(0, 10 ** CODICE_EMAIL.cifre)).padStart(CODICE_EMAIL.cifre, '0');
}

/**
 * HMAC del codice con una chiave derivata dal segreto dell'api e legato alla sfida: con un dump
 * del DB non si ricava il codice provando tutte le combinazioni, né lo si usa in un'altra sfida.
 */
export function hashCodice(segreto: string, hashTokenSfida: string, codice: string): string {
  const chiave = createHash('sha256').update(`haccp:codice-email:${segreto}`).digest();
  return createHmac('sha256', chiave).update(`v1:${hashTokenSfida}:${codice}`).digest('base64url');
}

/** Confronto a tempo costante con l'hash salvato nella sfida. */
export function codiceCorrisponde(
  segreto: string,
  hashTokenSfida: string,
  codice: string,
  atteso: string,
): boolean {
  const a = Buffer.from(hashCodice(segreto, hashTokenSfida, codice));
  const b = Buffer.from(atteso);
  return a.length === b.length && timingSafeEqual(a, b);
}
