/** 2FA TOTP (F-011): verifica dei codici, sfide del login in due fasi e cookie della sfida. */
import { createHash, randomBytes } from 'node:crypto';
import {
  leggiDueFattori,
  registraPassoTotp,
  statoDueFattori,
  usaCodiceBackup,
  type Db,
} from '@haccp/db';
import { RUOLI_DUE_FATTORI_OBBLIGATORIA } from '@haccp/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { decifra } from './cifratura.js';
import { hashCodiceBackup, verificaTotp } from './totp.js';

/**
 * Parametri tecnici di sicurezza (non valori HACCP): durata della sfida tra password e codice
 * e codici errati ammessi prima di dover reinserire la password.
 */
export const DURATA_SFIDA_SECONDI = 5 * 60;
export const TENTATIVI_CODICE = 5;

/** Nome mostrato nell'app di autenticazione. */
export const EMITTENTE_TOTP = 'Registri HACCP';

const COOKIE_SFIDA = '__Secure-haccp.due_fattori';
const PERCORSO_COOKIE = '/api/v1/auth/2fa';

/** F-235: `richiesta` è sempre falsa finché non arriva la 2FA via email (F-236). */
export const stato = (db: Db, utenteId: string) =>
  statoDueFattori(db, utenteId, RUOLI_DUE_FATTORI_OBBLIGATORIA);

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

/** Aggiunge un `Set-Cookie` senza sostituire quelli già impostati (es. da Better Auth). */
export function aggiungiCookie(reply: FastifyReply, cookie: string): void {
  const attuali = reply.getHeader('set-cookie');
  const elenco = Array.isArray(attuali) ? attuali : attuali ? [String(attuali)] : [];
  void reply.header('set-cookie', [...elenco, cookie]);
}

/**
 * Verifica un codice TOTP (una volta per intervallo) o un codice di backup (una volta in
 * assoluto) della 2FA **attiva** dell'utente. `false` anche se la 2FA non è attiva.
 */
export async function verificaCodice(
  db: Db,
  chiave: Buffer,
  utenteId: string,
  codice: string,
  adessoMs = Date.now(),
): Promise<boolean> {
  const df = await leggiDueFattori(db, utenteId);
  if (!df?.attivataIl) return false;
  if (/^\d{6}$/.test(codice)) {
    const passo = verificaTotp(decifra(chiave, df.segretoCifrato, utenteId), codice, adessoMs);
    return passo !== null && registraPassoTotp(db, utenteId, passo);
  }
  return usaCodiceBackup(db, utenteId, hashCodiceBackup(codice));
}
