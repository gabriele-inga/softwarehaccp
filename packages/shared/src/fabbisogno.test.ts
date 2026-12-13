import Decimal from 'decimal.js';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  convertiQuantita,
  dosiPerQuantita,
  proponiFefo,
  quantitaIngrediente,
  type LottoCandidato,
} from './fabbisogno.js';

const OGGI = '2026-12-12';
const lotto = (id: string, scadenza: string | null, residuo: number | null, unita = 'kg') =>
  ({ id, scadenza, residuo, unita }) satisfies LottoCandidato;

describe('F-243: dosi della ricetta', () => {
  // ESEMPIO – valore dimostrativo: 600 g di farina + 400 g di ricotta, resa 80% ⇒ 800 g a dose.
  const ricetta = {
    composizione: [
      { quantita: 600, unita: 'g' },
      { quantita: 0.4, unita: 'kg' },
    ],
    resaPercentuale: 80,
    porzioniPerRicetta: 8,
  };

  it('in peso con la resa', () => {
    expect(dosiPerQuantita(ricetta, 2, 'kg')?.toString()).toBe('2.5');
    expect(dosiPerQuantita(ricetta, 400, 'g')?.toString()).toBe('0.5');
  });

  it('resa non indicata: nessun calo', () => {
    expect(dosiPerQuantita({ ...ricetta, resaPercentuale: null }, 2, 'kg')?.toString()).toBe('2');
  });

  it('a pezzi con le porzioni, altrimenti non calcolabile', () => {
    expect(dosiPerQuantita(ricetta, 20, 'pz')?.toString()).toBe('2.5');
    expect(dosiPerQuantita({ ...ricetta, porzioniPerRicetta: null }, 20, 'pz')).toBeNull();
    expect(dosiPerQuantita(ricetta, 3, 'cartoni')).toBeNull();
    expect(dosiPerQuantita(ricetta, 2, 'l')).toBeNull();
    expect(
      dosiPerQuantita(
        { ...ricetta, composizione: [...ricetta.composizione, { quantita: 2, unita: 'pz' }] },
        2,
        'kg',
      ),
    ).toBeNull();
    expect(dosiPerQuantita({ ...ricetta, composizione: [] }, 2, 'kg')).toBeNull();
  });

  it('quantità degli ingredienti senza errori di virgola mobile', () => {
    expect(quantitaIngrediente(0.1, 3).toString()).toBe('0.3');
    expect(quantitaIngrediente(600, new Decimal(1).dividedBy(3)).toString()).toBe('200');
    expect(quantitaIngrediente(0.4, 2.5).toNumber()).toBe(1);
  });

  it('conversioni solo tra massa e tra volume', () => {
    expect(convertiQuantita(1500, 'g', 'kg')?.toString()).toBe('1.5');
    expect(convertiQuantita(0.25, 'l', 'ml')?.toString()).toBe('250');
    expect(convertiQuantita(1, 'l', 'kg')).toBeNull();
    expect(convertiQuantita(1, 'pz', 'kg')).toBeNull();
    expect(convertiQuantita(2, 'pz', 'pz')?.toString()).toBe('2');
  });
});

describe('F-243: proposta FEFO', () => {
  it('prima il lotto che scade prima, su più lotti, con la mancanza', () => {
    const p = proponiFefo(
      { quantita: 5, unita: 'kg' },
      [lotto('B', '2026-12-20', 3), lotto('A', '2026-12-14', 1.5), lotto('C', null, 10)],
      OGGI,
    );
    expect(p.prelievi.map((x) => [x.lottoId, x.quantita.toNumber()])).toEqual([
      ['A', 1.5],
      ['B', 3],
      ['C', 0.5],
    ]);
    expect(p.mancante.toNumber()).toBe(0);

    const corto = proponiFefo({ quantita: 5, unita: 'kg' }, [lotto('A', '2026-12-14', 1.2)], OGGI);
    expect(corto.mancante.toNumber()).toBe(3.8);
  });

  it('esclude scaduti, respinti, esauriti e unità non convertibili', () => {
    const p = proponiFefo(
      { quantita: 2, unita: 'kg' },
      [
        lotto('scaduto', '2026-12-11', 5),
        { ...lotto('respinto', '2026-12-13', 5), respinto: true },
        lotto('vuoto', '2026-12-13', 0),
        lotto('pezzi', '2026-12-13', 5, 'pz'),
        lotto('oggi', OGGI, 0.5),
        lotto('grammi', '2026-12-30', 800, 'g'),
      ],
      OGGI,
    );
    expect(p.prelievi.map((x) => [x.lottoId, x.quantita.toNumber()])).toEqual([
      ['oggi', 0.5],
      ['grammi', 800],
    ]);
    expect(p.mancante.toNumber()).toBe(0.7);
    expect(p.esclusi).toEqual({ scaduti: 1, respinti: 1, unitaDiverse: 1 });
  });

  it('un lotto senza quantità indicata copre il resto', () => {
    const p = proponiFefo(
      { quantita: 300, unita: 'g' },
      [lotto('X', '2026-12-15', null), lotto('Y', '2026-12-14', 0.1)],
      OGGI,
    );
    expect(p.prelievi.map((x) => [x.lottoId, x.quantita.toNumber()])).toEqual([
      ['Y', 0.1],
      ['X', 0.2],
    ]);
    expect(p.mancante.toNumber()).toBe(0);
  });

  it('proprietà: non supera mai residui né fabbisogno, e prelevato + mancante = fabbisogno', () => {
    const arbLotto = fc.record({
      scadenza: fc.option(
        fc.integer({ min: 1, max: 28 }).map((g) => `2026-12-${String(g).padStart(2, '0')}`),
      ),
      residuo: fc.integer({ min: 0, max: 50_000 }).map((n) => n / 1000),
    });
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000 }).map((n) => n / 1000),
        fc.array(arbLotto, { maxLength: 8 }),
        (fabbisogno, dati) => {
          const lotti = dati.map((d, i) => lotto(`L${String(i)}`, d.scadenza, d.residuo));
          const p = proponiFefo({ quantita: fabbisogno, unita: 'kg' }, lotti, OGGI);
          let totale = new Decimal(0);
          let ultima = '';
          for (const x of p.prelievi) {
            const l = lotti.find((y) => y.id === x.lottoId);
            expect(l).toBeDefined();
            if (!l) return;
            expect(x.quantita.lte(l.residuo ?? Infinity)).toBe(true);
            expect(l.scadenza === null || l.scadenza >= OGGI).toBe(true);
            const s = l.scadenza ?? '9999-12-31';
            expect(s >= ultima).toBe(true);
            ultima = s;
            totale = totale.plus(x.quantita);
          }
          expect(totale.plus(p.mancante).toNumber()).toBeCloseTo(fabbisogno, 3);
        },
      ),
    );
  });
});
