/** Lista locale di password compromesse (F-082). */
import { describe, expect, it } from 'vitest';
import { passwordContieneEmail, schemaNuovaPassword, schemaRegistrazione } from './auth.js';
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

  it('F-402: niente password di soli spazi né con dentro il proprio indirizzo email', () => {
    const spazi = schemaNuovaPassword.safeParse({
      token: 'abcdefghijklmnop',
      password: ' '.repeat(14),
    });
    expect(spazi.success).toBe(false);
    expect(spazi.error?.issues[0]?.message).toMatch(/solo di spazi/);

    const registra = (email: string, password: string) =>
      schemaRegistrazione.safeParse({ email, password, nome: 'Marco' });
    const uguale = registra('marco.rossi@esempio.it', 'marco.rossi@esempio.it');
    expect(uguale.success).toBe(false);
    expect(uguale.error?.issues[0]).toMatchObject({ path: ['password'] });
    expect(registra('Marco.Rossi@Esempio.it', 'MARCO.ROSSI@esempio.it!').success).toBe(false);
    expect(registra('marco.rossi@esempio.it', 'cavallo-batteria-graffetta').success).toBe(true);

    expect(passwordContieneEmail('x marco@esempio.it 1', 'marco@esempio.it')).toBe(true);
    expect(passwordContieneEmail('marco-esempio-lungo', 'marco@esempio.it')).toBe(false);
  });
});
