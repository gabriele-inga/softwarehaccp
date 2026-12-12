/** Allergeni delle ricette (F-303): propagazione dai semilavorati, tracce, dati mancanti. */
import { describe, expect, it } from 'vitest';
import {
  allergeniRicetta,
  matriceAllergeni,
  type DatiGrafoRicette,
  type MateriaAllergeni,
  type RicettaAllergeni,
} from './allergeni.js';

const m = (
  nome: string,
  allergeni: MateriaAllergeni['allergeni'],
  tracce: MateriaAllergeni['tracce'] = [],
): MateriaAllergeni => ({ nome, allergeni, tracce });
const riga = (materiaPrimaId: string | null, sottoRicettaId: string | null = null) => ({
  materiaPrimaId,
  sottoRicettaId,
});

describe('allergeniRicetta (F-303)', () => {
  const materie = new Map([
    ['farina', m('Farina', ['glutine'], ['soia'])],
    ['latte', m('Latte', ['latte'])],
    ['uova', m('Uova', ['uova'], ['latte'])],
    ['zucchero', m('Zucchero', [])],
    ['vaniglia', m('Vaniglia', null)],
  ]);

  it('una ricetta (o un semilavorato) senza composizione non è completa', () => {
    const ricette = new Map<string, RicettaAllergeni>([
      ['vuota', { nome: 'Vuota', righe: [] }],
      ['pane', { nome: 'Pane', righe: [riga('farina'), riga(null, 'vuota')] }],
    ]);
    expect(allergeniRicetta('vuota', ricette, materie)).toMatchObject({
      contiene: [],
      completo: false,
    });
    expect(allergeniRicetta('pane', ricette, materie)).toMatchObject({
      contiene: ['glutine'],
      completo: false,
    });
  });

  it('un semilavorato propaga allergeni e tracce al prodotto', () => {
    const ricette = new Map<string, RicettaAllergeni>([
      ['crema', { nome: 'Crema', righe: [riga('latte'), riga('uova'), riga('zucchero')] }],
      ['torta', { nome: 'Torta', righe: [riga(null, 'crema'), riga('farina')] }],
    ]);
    const a = allergeniRicetta('torta', ricette, materie);
    // In ordine di Allegato II; la traccia di latte delle uova è già un allergene presente.
    expect(a.contiene).toEqual(['glutine', 'uova', 'latte']);
    expect(a.tracce).toEqual(['soia']);
    expect(a.completo).toBe(true);
    expect(a.ingredienti.map((i) => [i.nome, i.via])).toEqual([
      ['Latte', ['Crema']],
      ['Uova', ['Crema']],
      ['Zucchero', ['Crema']],
      ['Farina', []],
    ]);
  });

  it('allergeni non indicati in una materia prima: risultato incompleto', () => {
    const ricette = new Map([['r', { nome: 'R', righe: [riga('zucchero'), riga('vaniglia')] }]]);
    const a = allergeniRicetta('r', ricette, materie);
    expect(a).toMatchObject({ contiene: [], completo: false, nonIndicati: ['Vaniglia'] });
  });

  it('cicli e ricette assenti non bloccano', () => {
    const ricette = new Map([
      ['a', { nome: 'A', righe: [riga(null, 'b'), riga('farina')] }],
      ['b', { nome: 'B', righe: [riga(null, 'a')] }],
    ]);
    expect(allergeniRicetta('a', ricette, materie)).toMatchObject({
      contiene: ['glutine'],
      completo: false,
    });
    expect(allergeniRicetta('x', ricette, materie).completo).toBe(false);
  });
});

describe('matriceAllergeni (F-303)', () => {
  it('righe per ricetta in ordine di nome, codici sconosciuti ignorati', () => {
    const d: DatiGrafoRicette = {
      ricette: [
        {
          id: 'b0000000-0000-4000-8000-000000000000',
          nome: 'Torta',
          tipo: 'prodotto',
          attiva: true,
          resaPercentuale: null,
          pesoPorzioneG: null,
          porzioniPerRicetta: null,
        },
        {
          id: 'a0000000-0000-4000-8000-000000000000',
          nome: 'Crema',
          tipo: 'semilavorato',
          attiva: true,
          resaPercentuale: null,
          pesoPorzioneG: null,
          porzioniPerRicetta: null,
        },
        {
          id: 'c0000000-0000-4000-8000-000000000000',
          nome: 'Vecchia',
          tipo: 'prodotto',
          attiva: false,
          resaPercentuale: null,
          pesoPorzioneG: null,
          porzioniPerRicetta: null,
        },
      ],
      righe: [
        {
          ricettaId: 'a0000000-0000-4000-8000-000000000000',
          materiaPrimaId: 'm1',
          sottoRicettaId: null,
          quantita: 1,
          unita: 'l',
        },
        {
          ricettaId: 'b0000000-0000-4000-8000-000000000000',
          materiaPrimaId: null,
          sottoRicettaId: 'a0000000-0000-4000-8000-000000000000',
          quantita: 100,
          unita: 'g',
        },
      ],
      materie: [
        {
          id: 'm1',
          nome: 'Latte',
          scheda: {
            nutrienti: {},
            riferimentoNutrienti: '100ml',
            allergeni: ['latte', 'sconosciuto'],
            tracce: null,
            pesoUnitarioG: null,
            densitaGMl: null,
          },
        },
      ],
    };
    const x = matriceAllergeni(d, (r) => r.attiva);
    expect(x.righe.map((r) => [r.nome, r.tipo, r.contiene, r.completo])).toEqual([
      ['Crema', 'semilavorato', ['latte'], true],
      ['Torta', 'prodotto', ['latte'], true],
    ]);
  });
});
