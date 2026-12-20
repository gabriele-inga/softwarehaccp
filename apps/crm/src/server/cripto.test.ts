import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cifra, decifra, impronta, SCOPI_HMAC, sha256, tokenCasuale, uguali } from './cripto.js';

/** Lo stesso controllo della colonna `crm.operatore.totp_segreto` (migrazione 0204). */
const FORMATO_DB = /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

describe('cripto del CRM', () => {
  const chiave = randomBytes(32);

  it('AES-256-GCM: va e torna, nel formato imposto dal database, con vettore nuovo ogni volta', () => {
    const a = cifra(chiave, 'JBSWY3DPEHPK3PXP', 'operatore-1');
    const b = cifra(chiave, 'JBSWY3DPEHPK3PXP', 'operatore-1');
    expect(a).toMatch(FORMATO_DB);
    expect(a).not.toBe(b);
    expect(decifra(chiave, a, 'operatore-1')).toBe('JBSWY3DPEHPK3PXP');
  });

  it('non si apre su un’altra riga, con un’altra chiave o se alterato', () => {
    const v = cifra(chiave, 'segreto', 'operatore-1');
    expect(() => decifra(chiave, v, 'operatore-2')).toThrow();
    expect(() => decifra(randomBytes(32), v, 'operatore-1')).toThrow();
    const parti = v.split('.');
    parti[3] = Buffer.from('altro').toString('base64url');
    expect(() => decifra(chiave, parti.join('.'), 'operatore-1')).toThrow();
  });

  it('HMAC con etichette di scopo diverse (C-6)', () => {
    const scopi = Object.keys(SCOPI_HMAC) as (keyof typeof SCOPI_HMAC)[];
    const valori = new Set(
      scopi.map((s) => impronta('segreto-lungo-almeno-32-caratteri!!', s, 'x')),
    );
    expect(valori.size).toBe(scopi.length);
    expect(new Set(Object.values(SCOPI_HMAC)).size).toBe(scopi.length);
  });

  it('token di 256 bit, SHA-256 esadecimale, confronto a tempo costante', () => {
    const t = tokenCasuale();
    expect(Buffer.from(t, 'base64url')).toHaveLength(32);
    expect(sha256(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(uguali('abc', 'abc')).toBe(true);
    expect(uguali('abc', 'abd')).toBe(false);
    expect(uguali('abc', 'abcd')).toBe(false);
  });
});
