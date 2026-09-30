/** Codice TOTP (RFC 6238, SHA-1, 30 s, 6 cifre) da un segreto in base32: per dati demo ed E2E. */
import { createHmac } from 'node:crypto';

export function codiceTotp(segretoBase32: string, adessoMs = Date.now()): string {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bit = '';
  for (const c of segretoBase32.replace(/\s/g, '')) {
    bit += alfabeto.indexOf(c).toString(2).padStart(5, '0');
  }
  const chiave = Buffer.from(bit.match(/.{8}/g)?.map((b) => parseInt(b, 2)) ?? []);
  const contatore = Buffer.alloc(8);
  contatore.writeBigUInt64BE(BigInt(Math.floor(adessoMs / 30_000)));
  const h = createHmac('sha1', chiave).update(contatore).digest();
  const o = (h[h.length - 1] ?? 0) & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
