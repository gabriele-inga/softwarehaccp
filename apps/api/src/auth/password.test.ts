import { describe, expect, it } from 'vitest';
import { hashPassword, verificaPassword } from './password.js';

describe('password (argon2id)', () => {
  it('produce un hash argon2id con sale casuale, verificabile', async () => {
    const primo = await hashPassword('una-password-lunga-1');
    const secondo = await hashPassword('una-password-lunga-1');
    expect(primo).toMatch(/^\$argon2id\$/);
    expect(primo).not.toBe(secondo);
    expect(await verificaPassword({ hash: primo, password: 'una-password-lunga-1' })).toBe(true);
    expect(await verificaPassword({ hash: primo, password: 'una-password-lunga-2' })).toBe(false);
  });

  it('un hash malformato conta come password errata, senza eccezioni', async () => {
    expect(await verificaPassword({ hash: 'non-un-hash', password: 'qualsiasi' })).toBe(false);
  });
});
