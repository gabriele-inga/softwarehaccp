/** Codici GS1 (F-306): cifra di controllo, GS1-128, Digital Link con gli esempi ufficiali. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  cifraControllo,
  elementiGs1,
  gtin14,
  gtinEan13,
  gtinValido,
  stringaGs1128,
  uriDigitalLink,
} from './gs1.js';

describe('GTIN (AI 01)', () => {
  it('cifra di controllo sull’esempio GS1 e su GTIN-8/12/14', () => {
    expect(cifraControllo('952012345678')).toBe(8);
    expect(gtinValido('9520123456788')).toBe(true);
    expect(gtinValido('9520123456789')).toBe(false);
    expect(gtinValido('96385074')).toBe(true);
    expect(gtinValido('036000291452')).toBe(true);
    expect(gtinValido('09520123456788')).toBe(true);
    expect(gtinValido('952012345678')).toBe(false);
    expect(gtinValido('95201234567a8')).toBe(false);
    expect(gtin14('96385074')).toBe('00000096385074');
    expect(gtinEan13('9520123456788')).toBe('9520123456788');
    expect(gtinEan13('09520123456788')).toBe('9520123456788');
    expect(gtinEan13('96385074')).toBeNull();
  });

  it('proprietà: ogni GTIN-13 con la sua cifra è valido, cambiando una cifra non lo è', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^\d{12}$/),
        fc.integer({ min: 0, max: 11 }),
        fc.integer({ min: 1, max: 9 }),
        (base, pos, delta) => {
          const g = base + String(cifraControllo(base));
          const c = (Number(g.charAt(pos)) + delta) % 10;
          const alterato = g.slice(0, pos) + String(c) + g.slice(pos + 1);
          return gtinValido(g) && !gtinValido(alterato);
        },
      ),
    );
  });
});

describe('GS1-128 e Digital Link', () => {
  it('esempi della GS1 Digital Link URI Syntax', () => {
    const d = {
      gtin: '9520123456788',
      data: { tipo: 'scadenza' as const, giorno: '2018-04-26' },
      pesoNettoG: null,
      lotto: 'ABC1',
    };
    expect(stringaGs1128(d)).toBe('(01)09520123456788(17)180426(10)ABC1');
    expect(uriDigitalLink(d)).toBe('https://id.gs1.org/01/09520123456788/10/ABC1?17=180426');
    expect(
      uriDigitalLink({ gtin: '9520123456788', data: null, pesoNettoG: 195, lotto: null }),
    ).toBe('https://id.gs1.org/01/09520123456788?3103=000195');
  });

  it('TMC con AI 15, peso prima del lotto, lotto non ammesso escluso, lotto codificato', () => {
    expect(
      elementiGs1({
        gtin: '96385074',
        data: { tipo: 'tmc', giorno: '2027-01-31' },
        pesoNettoG: 437.4,
        lotto: 'L/1',
      }),
    ).toEqual([
      ['01', '00000096385074'],
      ['15', '270131'],
      ['3103', '000437'],
      ['10', 'L/1'],
    ]);
    expect(uriDigitalLink({ gtin: '96385074', data: null, pesoNettoG: null, lotto: 'L/1' })).toBe(
      'https://id.gs1.org/01/00000096385074/10/L%2F1',
    );
    expect(
      elementiGs1({ gtin: '96385074', data: null, pesoNettoG: 2_000_000, lotto: 'àè' }),
    ).toEqual([['01', '00000096385074']]);
    // Parentesi escluse: delimitano gli AI nella scrittura leggibile.
    expect(elementiGs1({ gtin: '96385074', data: null, pesoNettoG: null, lotto: 'A(1)' })).toEqual([
      ['01', '00000096385074'],
    ]);
  });
});
