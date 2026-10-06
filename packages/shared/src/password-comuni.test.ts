/** Lista locale di password compromesse (F-082). */
import { describe, expect, it } from 'vitest';
import { schemaNuovaPassword, schemaRegistrazione } from './auth.js';
import { passwordCompromessa } from './password-comuni.js';

describe('password compromesse', () => {
  it('riconosce le voci della lista senza badare a maiuscole e punteggiatura finale', () => {
    expect(passwordCompromessa('Password1234')).toBe(true);
    expect(passwordCompromessa('  QWERTYUIOPAS! ')).toBe(true);
    expect(passwordCompromessa('forzajuve123')).toBe(true);
    expect(passwordCompromessa('zzzzzzzzzzzzzz')).toBe(true);
    expect(passwordCompromessa('cavallo-batteria-graffetta')).toBe(false);
  });

  it('registrazione e reimpostazione rifiutano una password comune', () => {
    const r = schemaRegistrazione.safeParse({
      email: 'a@b.it',
      password: 'password1234',
      nome: 'A',
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/troppo comune/);
    expect(
      schemaNuovaPassword.safeParse({ token: 'abcdefghijklmnop', password: '123456789012' })
        .success,
    ).toBe(false);
    expect(
      schemaRegistrazione.safeParse({
        email: 'a@b.it',
        password: 'cavallo-batteria-graffetta',
        nome: 'A',
      }).success,
    ).toBe(true);
  });
});
