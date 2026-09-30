/**
 * Cifratura dei segreti TOTP a livello applicativo (docs/10): AES-256-GCM con chiave da env
 * (`DUE_FATTORI_CHIAVE`, fuori dal DB). Il contesto (id utente) è dato autenticato: un segreto
 * copiato sulla riga di un altro utente non si decifra.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSIONE = 'v1';
const ALGORITMO = 'aes-256-gcm';

export function cifra(chiave: Buffer, dati: Buffer, contesto: string): string {
  const iv = randomBytes(12);
  const cifrario = createCipheriv(ALGORITMO, chiave, iv);
  cifrario.setAAD(Buffer.from(contesto));
  const testo = Buffer.concat([cifrario.update(dati), cifrario.final()]);
  const tag = cifrario.getAuthTag();
  return [VERSIONE, iv, tag, testo]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function decifra(chiave: Buffer, cifrato: string, contesto: string): Buffer {
  const [versione, iv, tag, testo] = cifrato.split('.');
  if (versione !== VERSIONE || !iv || !tag || testo === undefined) {
    throw new Error('segreto cifrato in un formato non riconosciuto');
  }
  const decifrario = createDecipheriv(ALGORITMO, chiave, Buffer.from(iv, 'base64url'));
  decifrario.setAAD(Buffer.from(contesto));
  decifrario.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decifrario.update(Buffer.from(testo, 'base64url')), decifrario.final()]);
}
