/** F-270: ricerca e filtri degli elenchi di «Produzione e lotti» nell'URL. */
import { describe, expect, it } from 'vitest';
import {
  contiene,
  ricercaClientiSpedizioni,
  ricercaDdt,
  ricercaFoodCost,
  ricercaLotti,
  ricercaLottiProduzione,
  ricercaMateriePrime,
  ricercaPreparazioni,
  ricercaRichiami,
  ricercaRichiamo,
  ricercaSpedizioni,
  ricercaTracciabilita,
} from './ricerca.js';

const ID = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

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
    expect(ricercaLottiProduzione({ stato: 'da_completare' })).toEqual({ stato: 'da_completare' });
    expect(ricercaLottiProduzione({ stato: 'inventato' })).toEqual({});
  });

  it('spedizioni, clienti, DDT, materie prime, food cost e richiami', () => {
    expect(ricercaSpedizioni({ cliente: ID, dal: '2026-12-01', al: '1/12/2026' })).toEqual({
      cliente: ID,
      dal: '2026-12-01',
    });
    expect(ricercaSpedizioni({ cliente: 'x', cerca: 15 })).toEqual({ cerca: '15' });
    expect(ricercaClientiSpedizioni({ disattivati: true })).toEqual({ disattivati: true });
    expect(ricercaClientiSpedizioni({ disattivati: false })).toEqual({});
    expect(ricercaDdt({ cerca: '145', al: '2026-12-01' })).toEqual({
      cerca: '145',
      al: '2026-12-01',
    });
    expect(ricercaMateriePrime({ disattivate: true, cerca: '' })).toEqual({ disattivate: true });
    expect(ricercaFoodCost({ mostra: 'incompleti' })).toEqual({ mostra: 'incompleti' });
    expect(ricercaFoodCost({ mostra: 'tutti' })).toEqual({});
    expect(ricercaRichiami({ tipo: 'ritiro' })).toEqual({ tipo: 'ritiro' });
    expect(ricercaRichiami({ tipo: 'altro' })).toEqual({});
  });

  it('tracciabilità: la ricerca fatta o la voce aperta, solo con un id ben formato', () => {
    expect(ricercaTracciabilita({ cerca: 'L12' })).toEqual({ cerca: 'L12' });
    expect(ricercaTracciabilita({ lotto: ID, preparazione: '1' })).toEqual({ lotto: ID });
    expect(ricercaRichiamo({ produzione: ID })).toEqual({ produzione: ID });
    expect(ricercaRichiamo({ lotto: 'javascript:1' })).toEqual({});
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
