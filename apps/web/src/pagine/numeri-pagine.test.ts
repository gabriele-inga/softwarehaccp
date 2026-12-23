/** F-408: numeri all'italiana nelle pagine rimaste, letti con il lettore unico di F-400. */
import type { ModelloDocumento } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { mesiDa } from './conservazione/PaginaConservazione.js';
import { giorniScadenze } from './lotti/PaginaCruscottoProduzione.js';
import { leggiDurata } from './lotti/ModuliMateriaPrima.js';
import { perApi } from './modelli-documento/PaginaCompilaModello.js';
import { numeroDa } from './strumenti/comune.js';

describe('numeroDa (strumenti e analisi)', () => {
  it('virgola, punto delle migliaia e segno meno', () => {
    expect(numeroDa('0,5')).toBe(0.5);
    expect(numeroDa('1.000')).toBe(1000);
    expect(numeroDa('1.250,00')).toBe(1250);
    expect(numeroDa('4,')).toBe(4);
    expect(numeroDa('-0,3')).toBe(-0.3);
    expect(numeroDa('')).toBeNull();
  });
  it('non valido ⇒ NaN, mai un valore cambiato', () => {
    expect(numeroDa('1e3')).toBeNaN();
    expect(numeroDa('1,2,3')).toBeNaN();
    expect(numeroDa('-2', { negativi: false })).toBeNaN();
  });
});

describe('interi delle pagine', () => {
  it('durata delle materie prime: intero positivo, vuoto = nessuna', () => {
    expect(leggiDurata('')).toBeNull();
    expect(leggiDurata('30')).toBe(30);
    expect(leggiDurata('1e2')).toBeUndefined();
    expect(leggiDurata('2,5')).toBeUndefined();
    expect(leggiDurata('0')).toBeUndefined();
    expect(leggiDurata('-3')).toBeUndefined();
  });
  it('giorni delle scadenze nel cruscotto', () => {
    expect(giorniScadenze('7')).toBe(7);
    expect(giorniScadenze('0')).toBe(0);
    expect(giorniScadenze('')).toBeNull();
    expect(giorniScadenze('1e1')).toBeNull();
    expect(giorniScadenze('-1')).toBeNull();
  });
  it('mesi di conservazione: «1.200» = 1200, oltre il massimo non valido', () => {
    expect(mesiDa('')).toBeNull();
    expect(mesiDa('1.200')).toBe(1200);
    expect(mesiDa('24')).toBe(24);
    expect(mesiDa('1201')).toBeUndefined();
    expect(mesiDa('1e2')).toBeUndefined();
  });
});

describe('modelli di documento: valori per l’api', () => {
  const modello = {
    sezioni: [
      {
        campi: [
          { id: 'peso', tipo: 'numero' },
          { id: 'nota', tipo: 'testo' },
        ],
      },
    ],
  } as unknown as ModelloDocumento;
  it('numero all’italiana convertito, scritto male resta testo', () => {
    expect(perApi(modello, { peso: '1.250,5', nota: '1,5' })).toEqual({
      peso: 1250.5,
      nota: '1,5',
    });
    expect(perApi(modello, { peso: '-3' })).toEqual({ peso: -3 });
    expect(perApi(modello, { peso: '1e3' })).toEqual({ peso: '1e3' });
    expect(perApi(modello, { peso: '' })).toEqual({});
  });
});
