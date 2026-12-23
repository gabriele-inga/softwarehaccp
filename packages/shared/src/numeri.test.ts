/** F-400 (collaudo B-03, B-18): lettura dei numeri scritti all'italiana. */
import { describe, expect, it } from 'vitest';
import { interoTra, leggiNumero, numeroOppureNull, testoNumero } from './numeri.js';

const valore = (testo: string, opzioni?: Parameters<typeof leggiNumero>[1]) => {
  const l = leggiNumero(testo, opzioni);
  return l.ok ? l.valore : l.errore;
};

describe('leggiNumero', () => {
  it('virgola decimale, punto delle migliaia e segno meno', () => {
    expect(valore('4,5')).toBe(4.5);
    expect(valore('1.000')).toBe(1000);
    expect(valore('1.250,00')).toBe(1250);
    expect(valore('1.234,50')).toBe(1234.5);
    expect(valore('12.500.000')).toBe(12_500_000);
    expect(valore('-3')).toBe(-3);
    expect(valore('−18,5')).toBe(-18.5);
    expect(valore(' 2 ')).toBe(2);
  });
  it('il punto da tastiera fisica vale come virgola se non è delle migliaia', () => {
    expect(valore('4.5')).toBe(4.5);
    expect(valore('12.75')).toBe(12.75);
  });
  it('«4,» vale 4 e «,5» vale 0,5', () => {
    expect(valore('4,')).toBe(4);
    expect(valore(',5')).toBe(0.5);
  });
  it('vuoto ⇒ null', () => {
    expect(valore('')).toBeNull();
    expect(valore('   ')).toBeNull();
  });
  it('errori con il motivo, mai un valore cambiato in silenzio', () => {
    expect(valore('1e3')).toBe('esponente');
    expect(valore('-')).toBe('incompleto');
    expect(valore(',')).toBe('incompleto');
    expect(valore('1,2,3')).toBe('formato');
    expect(valore('1.2.3')).toBe('formato');
    expect(valore('12.34,5')).toBe('formato');
    expect(valore('1,234.5')).toBe('formato');
    expect(valore('abc')).toBe('formato');
  });
  it('decimali, negativi, zero e massimo del campo', () => {
    expect(valore('4,123456', { decimali: 1 })).toBe('decimali');
    expect(leggiNumero('4,5', { decimali: 0 })).toEqual({
      ok: false,
      errore: 'decimali',
      decimali: 0,
    });
    // Gli zeri finali non sono decimali in più.
    expect(valore('4,50', { decimali: 1 })).toBe(4.5);
    expect(valore('-3', { negativi: false })).toBe('negativo');
    expect(valore('0', { zero: false })).toBe('zero');
    expect(valore('2.000.000', { massimo: 1_000_000 })).toBe('troppoGrande');
    expect(valore('-0')).toBe(0);
  });
});

describe('numeroOppureNull e testoNumero', () => {
  it('NaN per un testo non valido, così non passa per un valore', () => {
    expect(numeroOppureNull('1,5')).toBe(1.5);
    expect(numeroOppureNull('')).toBeNull();
    expect(numeroOppureNull('-3', { negativi: false })).toBeNaN();
  });
  it('testo modificabile senza punto delle migliaia', () => {
    expect(testoNumero(1250.5)).toBe('1250,5');
    expect(testoNumero(null)).toBe('');
  });
});

describe('interoTra (F-408)', () => {
  it('intero nell’intervallo, letto all’italiana', () => {
    expect(interoTra('3', 1, 99)).toBe(3);
    expect(interoTra('1.000', 1, 5000)).toBe(1000);
    expect(interoTra('4,', 1, 99)).toBe(4);
    expect(interoTra('0', 0, 10)).toBe(0);
  });
  it('null se vuoto, non valido, con decimali o fuori intervallo', () => {
    expect(interoTra('', 1, 99)).toBeNull();
    expect(interoTra('1e1', 1, 99)).toBeNull();
    expect(interoTra('2,5', 1, 99)).toBeNull();
    expect(interoTra('-1', 0, 99)).toBeNull();
    expect(interoTra('100', 1, 99)).toBeNull();
  });
});
