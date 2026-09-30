/**
 * TOTP (RFC 6238, HMAC-SHA1, 30 s, 6 cifre: il profilo supportato da tutte le app di
 * autenticazione) e codici di backup, con sole primitive di `node:crypto`.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const PERIODO_SECONDI = 30;
export const CIFRE = 6;
/** Intervalli accettati prima e dopo quello corrente: tolleranza per l'orologio del telefono. */
export const FINESTRA = 1;
export const NUMERO_CODICI_BACKUP = 10;

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function inBase32(dati: Buffer): string {
  let bit = 0;
  let valore = 0;
  let uscita = '';
  for (const byte of dati) {
    valore = (valore << 8) | byte;
    bit += 8;
    while (bit >= 5) {
      uscita += BASE32.charAt((valore >>> (bit - 5)) & 31);
      bit -= 5;
    }
  }
  if (bit > 0) uscita += BASE32.charAt((valore << (5 - bit)) & 31);
  return uscita;
}

export function daBase32(testo: string): Buffer {
  const pulito = testo.toUpperCase().replace(/[\s=-]/g, '');
  const byte: number[] = [];
  let bit = 0;
  let valore = 0;
  for (const c of pulito) {
    const i = BASE32.indexOf(c);
    if (i < 0) throw new Error('base32 non valido');
    valore = (valore << 5) | i;
    bit += 5;
    if (bit >= 8) {
      byte.push((valore >>> (bit - 8)) & 255);
      bit -= 8;
    }
  }
  return Buffer.from(byte);
}

/** Segreto nuovo: 160 bit, come raccomandato da RFC 4226. */
export function generaSegreto(): Buffer {
  return randomBytes(20);
}

export function passoCorrente(adessoMs: number): number {
  return Math.floor(adessoMs / 1000 / PERIODO_SECONDI);
}

export function codiceTotp(segreto: Buffer, passo: number, cifre = CIFRE): string {
  const contatore = Buffer.alloc(8);
  contatore.writeBigUInt64BE(BigInt(passo));
  const hmac = createHmac('sha1', segreto).update(contatore).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0xf;
  const binario = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binario % 10 ** cifre).padStart(cifre, '0');
}

/** Passo TOTP a cui corrisponde `codice` (entro la finestra), oppure `null`. */
export function verificaTotp(segreto: Buffer, codice: string, adessoMs: number): number | null {
  if (!/^\d{6}$/.test(codice)) return null;
  const atteso = Buffer.from(codice);
  const corrente = passoCorrente(adessoMs);
  let trovato: number | null = null;
  // Si confrontano sempre tutti gli intervalli: tempo costante rispetto a quale coincide.
  for (let d = -FINESTRA; d <= FINESTRA; d++) {
    if (timingSafeEqual(Buffer.from(codiceTotp(segreto, corrente + d)), atteso)) {
      trovato ??= corrente + d;
    }
  }
  return trovato;
}

/** URI `otpauth://` da mostrare come QR code. */
export function uriOtpauth(segreto: Buffer, account: string, emittente: string): string {
  const etichetta = `${encodeURIComponent(emittente)}:${encodeURIComponent(account)}`;
  const parametri = new URLSearchParams({
    secret: inBase32(segreto),
    issuer: emittente,
    algorithm: 'SHA1',
    digits: String(CIFRE),
    period: String(PERIODO_SECONDI),
  });
  return `otpauth://totp/${etichetta}?${parametri.toString()}`;
}

/* Codici di backup: 10 caratteri (50 bit) senza simboli ambigui, mostrati come `xxxxx-xxxxx`. */

const ALFABETO_BACKUP = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generaCodiciBackup(n = NUMERO_CODICI_BACKUP): string[] {
  return Array.from({ length: n }, () => {
    const c = Array.from({ length: 10 }, () =>
      ALFABETO_BACKUP.charAt(randomInt(ALFABETO_BACKUP.length)),
    ).join('');
    return `${c.slice(0, 5)}-${c.slice(5)}`;
  });
}

/**
 * Hash di un codice di backup (maiuscole e trattino ignorati). SHA-256 basta: il codice è
 * casuale con 50 bit di entropia e ognuno vale una volta, non è una password scelta a mano.
 */
export function hashCodiceBackup(codice: string): string {
  const normalizzato = codice.toLowerCase().replace(/[^a-z0-9]/g, '');
  return createHash('sha256').update(normalizzato).digest('hex');
}
