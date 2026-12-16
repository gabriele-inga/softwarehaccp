/** F-270: zoom dell'anteprima dei file. */
import { describe, expect, it } from 'vitest';
import { passoZoom, percentoZoom, zoomRotella } from './zoom.js';

const A4 = { larghezza: 794, altezza: 1123 };
const SCHERMO = { larghezza: 1400, altezza: 800 };
const TELEFONO = { larghezza: 344, altezza: 600 };

describe('percentoZoom', () => {
  it('un documento si apre alla dimensione reale, o più piccolo se non ci sta in larghezza', () => {
    expect(percentoZoom('iniziale', A4, SCHERMO)).toBe(100);
    expect(percentoZoom('iniziale', A4, TELEFONO)).toBe(43);
    // Non ancora misurato (o testo che va a capo da solo).
    expect(percentoZoom('iniziale', null, SCHERMO)).toBe(100);
    expect(percentoZoom('iniziale', A4, { larghezza: 0, altezza: 0 })).toBe(100);
  });

  it('una pagina piccola, come un’etichetta, si apre ingrandita ma mai oltre il doppio', () => {
    expect(percentoZoom('iniziale', { larghezza: 378, altezza: 265 }, SCHERMO)).toBe(148);
    expect(percentoZoom('iniziale', { larghezza: 189, altezza: 113 }, SCHERMO)).toBe(200);
  });

  it('un’immagine si vede tutta e non viene ingrandita', () => {
    expect(percentoZoom('iniziale', { larghezza: 4000, altezza: 3000 }, SCHERMO, true)).toBe(26);
    expect(percentoZoom('iniziale', { larghezza: 64, altezza: 48 }, SCHERMO, true)).toBe(100);
  });

  it('adatta alla larghezza e pagina intera', () => {
    expect(percentoZoom('larghezza', A4, SCHERMO)).toBe(176);
    expect(percentoZoom('pagina', A4, SCHERMO)).toBe(71);
  });

  it('una percentuale scelta resta nei limiti', () => {
    expect(percentoZoom(150, A4, SCHERMO)).toBe(150);
    expect(percentoZoom(5, A4, SCHERMO)).toBe(25);
    expect(percentoZoom(900, A4, SCHERMO)).toBe(400);
  });
});

it('passoZoom: il passo vicino, in su e in giù, fino ai limiti', () => {
  expect(passoZoom(100, 1)).toBe(125);
  expect(passoZoom(100, -1)).toBe(90);
  expect(passoZoom(43, 1)).toBe(50);
  expect(passoZoom(43, -1)).toBe(33);
  expect(passoZoom(400, 1)).toBe(400);
  expect(passoZoom(25, -1)).toBe(25);
});

it('zoomRotella: proporzionale al gesto e nei limiti', () => {
  expect(zoomRotella(100, -100)).toBe(122);
  expect(zoomRotella(100, 100)).toBe(82);
  expect(zoomRotella(100, -2)).toBe(102);
  expect(zoomRotella(390, -100)).toBe(400);
  expect(zoomRotella(26, 100)).toBe(25);
});
