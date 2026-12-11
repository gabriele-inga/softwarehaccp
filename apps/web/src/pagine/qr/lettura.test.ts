import { describe, expect, it } from 'vitest';
import { tokenDaTesto } from './lettura.js';

describe('tokenDaTesto (F-036)', () => {
  const token = 'a'.repeat(32) + '0123456789';
  it('URL dell’etichetta o token nudo', () => {
    expect(tokenDaTesto(`https://app.esempio.it/qr/${token}`)).toBe(token);
    expect(tokenDaTesto(`https://app.esempio.it/q/${token}`)).toBe(token);
    expect(tokenDaTesto(`http://localhost:5173/q/${token}/`)).toBe(token);
    expect(tokenDaTesto(` ${token} `)).toBe(token);
  });
  it('altro contenuto: null', () => {
    expect(tokenDaTesto('https://altro.it/pagina')).toBeNull();
    expect(tokenDaTesto('https://app.esempio.it/q/corto')).toBeNull();
    expect(tokenDaTesto(`https://app.esempio.it/qrx/${'a'.repeat(32)}`)).toBeNull();
    expect(tokenDaTesto('testo qualsiasi')).toBeNull();
  });
});
