import { describe, expect, it } from 'vitest';
import { lottoDaTesto, tokenDaTesto } from './lettura.js';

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

describe('lottoDaTesto (F-242)', () => {
  const [a, s, l] = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
  ];
  it('link della scheda del lotto', () => {
    expect(lottoDaTesto(`https://app.esempio.it/t/${a}/lotti/${s}/${l}`)).toEqual({
      tenantId: a,
      sedeId: s,
      lottoId: l,
    });
  });
  it('altro contenuto: null', () => {
    expect(lottoDaTesto(`https://app.esempio.it/t/${a}/lotti`)).toBeNull();
    expect(lottoDaTesto(`https://app.esempio.it/t/${a}/lotti/${s}/x`)).toBeNull();
    expect(lottoDaTesto(l)).toBeNull();
    expect(lottoDaTesto('testo qualsiasi')).toBeNull();
  });
});
