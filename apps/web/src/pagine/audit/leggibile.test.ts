import { describe, expect, it } from 'vitest';
import { righeConfronto, testoValore, umanizza } from './leggibile.js';

const siNo = { si: 'sì', no: 'no' };

describe('registro attività leggibile (F-403, B-36)', () => {
  it('nomi tecnici senza trattini bassi né maiuscole interne', () => {
    expect(umanizza('valoriEsempio')).toBe('Valori esempio');
    expect(umanizza('contaminazione_crociata')).toBe('Contaminazione crociata');
    expect(umanizza('limiti')).toBe('Limiti');
  });

  it('righe del confronto con i dati cambiati', () => {
    expect(
      righeConfronto(
        { limiti: { t: { max: 4 } }, nome: 'Frigo' },
        { limiti: { t: { max: 3 } }, nome: 'Frigo' },
      ),
    ).toEqual([
      { chiave: 'limiti', prima: { t: { max: 4 } }, dopo: { t: { max: 3 } }, cambiato: true },
      { chiave: 'nome', prima: 'Frigo', dopo: 'Frigo', cambiato: false },
    ]);
    expect(righeConfronto(null, { nome: 'Nuovo' })).toEqual([
      { chiave: 'nome', prima: undefined, dopo: 'Nuovo', cambiato: true },
    ]);
    expect(righeConfronto([1, 2], null)).toBeNull();
  });

  it('valori in chiaro', () => {
    expect(testoValore(null, siNo)).toBe('—');
    expect(testoValore(true, siNo)).toBe('sì');
    expect(testoValore(['a', 'b'], siNo)).toBe('a, b');
    expect(testoValore(4.5, siNo)).toBe('4,5');
    expect(testoValore({ max: 4 }, siNo)).toBe('{"max":4}');
  });
});
