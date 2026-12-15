/** F-270: ricerca e filtri degli elenchi di «Produzione e lotti» nell'URL. */
import { describe, expect, it } from 'vitest';
import { contiene, ricercaLotti, ricercaLottiProduzione, ricercaPreparazioni } from './ricerca.js';

describe('parametri di ricerca', () => {
  it('tengono solo i valori riconosciuti', () => {
    expect(ricercaPreparazioni({ cerca: 'ragù', altro: 1 })).toEqual({ cerca: 'ragù' });
    expect(ricercaPreparazioni({ cerca: '  ' })).toEqual({});
    expect(ricercaPreparazioni({ cerca: 145 })).toEqual({ cerca: '145' });
    expect(ricercaLotti({ esauriti: true, cerca: {} })).toEqual({ esauriti: true });
    expect(ricercaLotti({ esauriti: 'true' })).toEqual({});
    expect(ricercaLottiProduzione({ stato: 'bloccato', cerca: 'rav' })).toEqual({
      cerca: 'rav',
      stato: 'bloccato',
    });
    expect(ricercaLottiProduzione({ stato: 'inventato' })).toEqual({});
  });
});

describe('contiene', () => {
  const campi = ['Mozzarella (demo)', 'MZ-0915', null, 'Latteria Val di Sole'];
  it('tutte le parole, in campi diversi, senza maiuscole né accenti', () => {
    expect(contiene('', campi)).toBe(true);
    expect(contiene('mz-09', campi)).toBe(true);
    expect(contiene('SOLE mozz', campi)).toBe(true);
    expect(contiene('mozz ricotta', campi)).toBe(false);
    expect(contiene('ragu', ['Ragù di carne'])).toBe(true);
  });
});
