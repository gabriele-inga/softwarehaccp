/**
 * Motore nutrizionale (F-302): esempi calcolati a mano e proprietà (fast-check). I valori delle
 * materie prime sono di fantasia, scelti per rendere i conti verificabili.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  arrotondaNutriente,
  calcolaNutrizione,
  type MateriaPerCalcolo,
  type RicettaPerCalcolo,
} from './nutrizione.js';

const materia = (
  nome: string,
  n: MateriaPerCalcolo['nutrienti'],
  extra = {},
): MateriaPerCalcolo => ({
  nome,
  nutrienti: n,
  riferimentoNutrienti: '100g',
  pesoUnitarioG: null,
  densitaGMl: null,
  ...extra,
});
const ricetta = (
  nome: string,
  righe: RicettaPerCalcolo['righe'],
  extra: Partial<RicettaPerCalcolo> = {},
): RicettaPerCalcolo => ({
  nome,
  resaPercentuale: null,
  pesoPorzioneG: null,
  porzioniPerRicetta: null,
  righe,
  ...extra,
});
const mp = (id: string, quantita: number, unita: 'g' | 'kg' | 'ml' | 'l' | 'pz' = 'g') => ({
  materiaPrimaId: id,
  sottoRicettaId: null,
  quantita,
  unita,
});
const sr = (id: string, quantita: number, unita: 'g' | 'kg' | 'ml' = 'g') => ({
  materiaPrimaId: null,
  sottoRicettaId: id,
  quantita,
  unita,
});
const completa = {
  energia_kj: 0,
  energia_kcal: 0,
  grassi: 0,
  grassi_saturi: 0,
  carboidrati: 0,
  zuccheri: 0,
  proteine: 0,
  sale: 0,
};

describe('calcolaNutrizione (F-302)', () => {
  it('due ingredienti: media pesata, energia dall’Allegato XIV', () => {
    const materie = new Map([
      ['a', materia('A', { ...completa, grassi: 10, carboidrati: 50, proteine: 10, sale: 1 })],
      ['b', materia('B', { ...completa, grassi: 0, carboidrati: 0, proteine: 20, sale: 0 })],
    ]);
    const ricette = new Map([['r', ricetta('R', [mp('a', 300), mp('b', 100)])]]);
    const n = calcolaNutrizione('r', ricette, materie);
    expect(n.pesoIngredientiG).toBe(400);
    expect(n.pesoFinaleG).toBe(400);
    // (300·10 + 100·0)/400 = 7,5; carboidrati 37,5; proteine (30+20)/400·100 = 12,5; sale 0,75.
    expect(n.per100g?.grassi).toEqual({ valore: 7.5, completo: true });
    expect(n.per100g?.carboidrati.valore).toBe(37.5);
    expect(n.per100g?.proteine.valore).toBe(12.5);
    expect(n.per100g?.sale.valore).toBe(0.75);
    // kJ = 37,5·17 + 12,5·17 + 7,5·37 = 1127,5; kcal = 37,5·4 + 12,5·4 + 7,5·9 = 267,5.
    expect(n.per100g?.energia_kj).toEqual({ valore: 1127.5, completo: true });
    expect(n.per100g?.energia_kcal.valore).toBe(267.5);
    expect(n.avvisi).toEqual([]);
  });

  it('resa: il calo di peso concentra i nutrienti; porzione', () => {
    const materie = new Map([['a', materia('A', { ...completa, proteine: 20 })]]);
    const ricette = new Map([
      ['r', ricetta('R', [mp('a', 1, 'kg')], { resaPercentuale: 80, pesoPorzioneG: 150 })],
    ]);
    const n = calcolaNutrizione('r', ricette, materie);
    expect(n.pesoFinaleG).toBe(800);
    expect(n.per100g?.proteine.valore).toBe(25);
    expect(n.pesoPorzioneG).toBe(150);
    expect(n.perPorzione?.proteine.valore).toBe(37.5);
    // Porzioni per ricetta: peso finale diviso il numero di porzioni.
    const n2 = calcolaNutrizione(
      'r',
      new Map([['r', ricetta('R', [mp('a', 1, 'kg')], { porzioniPerRicetta: 4 })]]),
      materie,
    );
    expect(n2.pesoPorzioneG).toBe(250);
    expect(n2.perPorzione?.proteine.valore).toBe(50);
  });

  it('semilavorato con resa dentro un prodotto', () => {
    const materie = new Map([
      ['acqua', materia('Acqua', { ...completa })],
      ['zucchero', materia('Zucchero', { ...completa, carboidrati: 100, zuccheri: 100 })],
    ]);
    const ricette = new Map([
      // Sciroppo: 500 g + 500 g, resa 50% → 500 g con 100 g di zucchero ogni 100 g.
      [
        'sciroppo',
        ricetta('Sciroppo', [mp('acqua', 500), mp('zucchero', 500)], { resaPercentuale: 50 }),
      ],
      ['dolce', ricetta('Dolce', [sr('sciroppo', 50), mp('acqua', 50)])],
    ]);
    const n = calcolaNutrizione('dolce', ricette, materie);
    expect(n.pesoFinaleG).toBe(100);
    expect(n.per100g?.zuccheri.valore).toBe(50);
  });

  it('pezzi e volumi: conversioni con peso unitario e densità, altrimenti avviso', () => {
    const materie = new Map([
      ['uovo', materia('Uovo', { ...completa, proteine: 12 }, { pesoUnitarioG: 50 })],
      [
        'olio',
        materia(
          'Olio',
          { ...completa, grassi: 92 },
          { riferimentoNutrienti: '100ml', densitaGMl: 0.92 },
        ),
      ],
      ['latte', materia('Latte', { ...completa, proteine: 3 })],
    ]);
    const ok = calcolaNutrizione(
      'r',
      new Map([['r', ricetta('R', [mp('uovo', 2, 'pz'), mp('olio', 100, 'ml')])]]),
      materie,
    );
    // 2 uova = 100 g (12 g proteine); 100 ml d'olio = 92 g (92 g grassi); totale 192 g.
    expect(ok.pesoFinaleG).toBe(192);
    expect(ok.per100g?.grassi.valore).toBeCloseTo(47.916667, 5);
    const ko = calcolaNutrizione(
      'r',
      new Map([['r', ricetta('R', [mp('latte', 1, 'l')])]]),
      materie,
    );
    expect(ko.per100g).toBeNull();
    expect(ko.avvisi).toEqual([{ tipo: 'conversione', nome: 'Latte', unita: 'l' }]);
  });

  it('nutrienti mancanti: totale segnato incompleto e avviso', () => {
    const materie = new Map([
      ['a', materia('A', { ...completa, grassi: 5 })],
      ['b', materia('B', { grassi: 5 })],
    ]);
    const n = calcolaNutrizione(
      'r',
      new Map([['r', ricetta('R', [mp('a', 100), mp('b', 100)])]]),
      materie,
    );
    expect(n.per100g?.grassi).toEqual({ valore: 5, completo: true });
    expect(n.per100g?.proteine.completo).toBe(false);
    expect(n.per100g?.energia_kcal.completo).toBe(false);
    expect(n.avvisi[0]).toMatchObject({ tipo: 'nutrienti_mancanti', nome: 'B' });
  });

  it('cicli e ingredienti assenti non bloccano: avviso', () => {
    const ricette = new Map([
      ['a', ricetta('A', [sr('b', 10)])],
      ['b', ricetta('B', [sr('a', 10)])],
    ]);
    const n = calcolaNutrizione('a', ricette, new Map());
    expect(n.avvisi.map((a) => a.tipo)).toContain('annidamento');
    expect(calcolaNutrizione('x', ricette, new Map()).per100g).toBeNull();
  });

  it('proprietà: moltiplicare tutte le quantità non cambia i valori per 100 g', () => {
    const valori = fc.record({
      grassi: fc.double({ min: 0, max: 100, noNaN: true }),
      proteine: fc.double({ min: 0, max: 100, noNaN: true }),
      sale: fc.double({ min: 0, max: 10, noNaN: true }),
    });
    fc.assert(
      fc.property(
        fc.array(fc.tuple(valori, fc.integer({ min: 1, max: 5000 })), {
          minLength: 1,
          maxLength: 6,
        }),
        fc.integer({ min: 2, max: 50 }),
        fc.option(fc.integer({ min: 10, max: 200 }), { nil: null }),
        (righe, k, resa) => {
          const materie = new Map(righe.map(([v], i) => [`m${String(i)}`, materia('M', v)]));
          const base = ricetta(
            'R',
            righe.map(([, q], i) => mp(`m${String(i)}`, q)),
            { resaPercentuale: resa },
          );
          const scalata = {
            ...base,
            righe: base.righe.map((r) => ({ ...r, quantita: r.quantita * k })),
          };
          const a = calcolaNutrizione('r', new Map([['r', base]]), materie).per100g;
          const b = calcolaNutrizione('r', new Map([['r', scalata]]), materie).per100g;
          for (const c of ['grassi', 'proteine', 'sale'] as const)
            expect(b?.[c].valore).toBeCloseTo(a?.[c].valore ?? NaN, 4);
        },
      ),
    );
  });

  it('proprietà: senza resa, i valori per 100 g stanno tra il minimo e il massimo degli ingredienti', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(fc.double({ min: 0, max: 100, noNaN: true }), fc.integer({ min: 1, max: 1000 })),
          { minLength: 1, maxLength: 8 },
        ),
        (righe) => {
          const materie = new Map(
            righe.map(([g], i) => [`m${String(i)}`, materia('M', { grassi: g })]),
          );
          const r = ricetta(
            'R',
            righe.map(([, q], i) => mp(`m${String(i)}`, q)),
          );
          const v =
            calcolaNutrizione('r', new Map([['r', r]]), materie).per100g?.grassi.valore ?? NaN;
          const gs = righe.map(([g]) => g);
          expect(v).toBeGreaterThanOrEqual(Math.min(...gs) - 1e-6);
          expect(v).toBeLessThanOrEqual(Math.max(...gs) + 1e-6);
        },
      ),
    );
  });
});

describe('arrotondaNutriente (F-302, regole da validare)', () => {
  it('esempi della tabella', () => {
    expect(arrotondaNutriente('energia_kj', 1127.5).testo).toBe('1128');
    expect(arrotondaNutriente('grassi', 12.45).testo).toBe('12');
    expect(arrotondaNutriente('grassi', 11.5).testo).toBe('12');
    expect(arrotondaNutriente('grassi', 7.45).testo).toBe('7,5');
    expect(arrotondaNutriente('grassi', 9.96).testo).toBe('10');
    expect(arrotondaNutriente('grassi', 0.5)).toEqual({
      valore: 0,
      sottoSoglia: true,
      testo: '< 0,5',
    });
    expect(arrotondaNutriente('grassi_saturi', 0.1).testo).toBe('< 0,1');
    expect(arrotondaNutriente('grassi_saturi', 0.15).testo).toBe('0,2');
    expect(arrotondaNutriente('sale', 1.25).testo).toBe('1,3');
    expect(arrotondaNutriente('sale', 0.756).testo).toBe('0,76');
    expect(arrotondaNutriente('sale', 0.0125).testo).toBe('< 0,01');
  });

  it('proprietà: l’errore non supera mezza unità dell’ultima cifra', () => {
    fc.assert(
      fc.property(fc.double({ min: 0.51, max: 5000, noNaN: true }), (v) => {
        const r = arrotondaNutriente('proteine', v);
        const passo = v >= 9.95 ? 1 : 0.1;
        expect(Math.abs(r.valore - v)).toBeLessThanOrEqual(passo / 2 + 1e-9);
      }),
    );
  });
});
