/** F-350, L-45 e L-46: testi che non si vedono e mezzi caratteri. */
import { describe, expect, it } from 'vitest';
import { riga, testoNota } from './comuni.js';

const campi = [
  ['riga', riga(40)],
  ['nota', testoNota],
] as const;

describe.each(campi)('testo in ingresso: %s', (_nome, schema) => {
  it.each([
    ['spazio di larghezza zero', '\u200b'],
    ['invisibili di più tipi', '\u200b\u200d\u2060\ufeff\u00ad'],
    ['invisibili fra spazi', ' \u200b \u00a0 \u3000 '],
    ['selettore di variante da solo', '\ufe0f'],
    ['riempitivo coreano', '\u3164'],
    ['braille vuoto', '\u2800'],
    ['soli spazi', '   '],
    ['prima metà di un carattere', 'testo \ud800'],
    ['seconda metà di un carattere', '\udc00 testo'],
  ])('rifiutato: %s', (_caso, testo) => {
    expect(schema.safeParse(testo).success).toBe(false);
  });

  it.each([
    ['lettere accentate', 'Caffè Città'],
    ['accento staccato', 'Caffe\u0300'],
    ['emoji', '👍'],
    ['emoji composta con ZWJ', '👩\u200d🍳'],
    ['emoji con selettore di variante', '❤\ufe0f'],
    ['bandiera', '🇮🇹'],
    ['invisibile dentro un testo', 'Pizze\u200bria'],
    ['altri alfabeti', '寿司 مطعم'],
    ['solo punteggiatura', '-'],
  ])('accettato e non cambiato: %s', (_caso, testo) => {
    expect(schema.parse(testo)).toBe(testo);
  });
});
