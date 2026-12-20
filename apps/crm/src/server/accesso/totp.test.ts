/**
 * F-339 (C-12, S-73): la libreria `otpauth` calcola i codici TOTP come l'RFC 6238.
 * Vettori dell'Appendice B dell'RFC (8 cifre, intervallo di 30 secondi, T0 = 0): la chiave è la
 * stringa ASCII `1234567890…` ripetuta fino a 20, 32 o 64 byte secondo l'algoritmo.
 */
import { Secret, TOTP } from 'otpauth';
import { describe, expect, it } from 'vitest';

const CHIAVI = {
  SHA1: '12345678901234567890',
  SHA256: '12345678901234567890123456789012',
  SHA512: '1234567890123456789012345678901234567890123456789012345678901234',
} as const;

type Algoritmo = keyof typeof CHIAVI;

/** [secondi dall'epoca, SHA1, SHA256, SHA512] — RFC 6238, Appendice B. */
const VETTORI: readonly (readonly [number, string, string, string])[] = [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826'],
];

function totp(algoritmo: Algoritmo, cifre: number): TOTP {
  return new TOTP({
    algorithm: algoritmo,
    digits: cifre,
    period: 30,
    secret: Secret.fromLatin1(CHIAVI[algoritmo]),
  });
}

describe('otpauth: vettori dell’RFC 6238', () => {
  const algoritmi: readonly Algoritmo[] = ['SHA1', 'SHA256', 'SHA512'];

  for (const [i, algoritmo] of algoritmi.entries()) {
    it(`${algoritmo}: i sei codici a 8 cifre dell'Appendice B`, () => {
      for (const vettore of VETTORI) {
        const atteso = vettore[i + 1];
        expect(totp(algoritmo, 8).generate({ timestamp: vettore[0] * 1000 })).toBe(atteso);
      }
    });
  }

  it('con i parametri del CRM (SHA-1, 6 cifre) il codice sono le ultime 6 cifre del vettore', () => {
    for (const [secondi, sha1] of VETTORI) {
      expect(totp('SHA1', 6).generate({ timestamp: secondi * 1000 })).toBe(sha1.slice(-6));
    }
  });

  it('validate: accetta il codice dell’intervallo e, con tolleranza 1, quello accanto', () => {
    const t = totp('SHA1', 6);
    const adesso = 1111111109 * 1000;
    const codice = t.generate({ timestamp: adesso });
    expect(t.validate({ token: codice, timestamp: adesso, window: 1 })).toBe(0);
    expect(t.validate({ token: codice, timestamp: adesso + 30_000, window: 1 })).toBe(-1);
    expect(t.validate({ token: codice, timestamp: adesso + 90_000, window: 1 })).toBeNull();
    expect(t.validate({ token: '000000', timestamp: adesso, window: 1 })).toBeNull();
  });
});
