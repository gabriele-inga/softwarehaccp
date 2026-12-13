import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import {
  costoEffettivoLotto,
  costoRicetta,
  euroAiCentesimi,
  foodCost,
  PARAMETRI_FOOD_COST_VUOTI,
  percentualeAlDecimo,
  quantitaNellUnitaDelCosto,
  type CostoMateria,
  type DatiCosto,
  type RicettaCosto,
} from './food-cost.js';

// ESEMPIO – valori dimostrativi: costi, pesi e parametri inventati per i test.
const materia = (nome: string, costo: CostoMateria['costo'], extra: Partial<CostoMateria> = {}) =>
  ({ nome, costo, pesoUnitarioG: null, densitaGMl: null, ...extra }) satisfies CostoMateria;

const materie = new Map<string, CostoMateria>([
  ['farina', materia('Farina', { importo: 0.8, unita: 'kg', fonte: 'scheda' })],
  ['uova', materia('Uova', { importo: 0.25, unita: 'pz', fonte: 'arrivo' }, { pesoUnitarioG: 50 })],
  ['latte', materia('Latte', { importo: 1.2, unita: 'l', fonte: 'scheda' }, { densitaGMl: 1.03 })],
  ['sale', materia('Sale', null)],
]);
const ricette = new Map<string, RicettaCosto>([
  [
    'pasta',
    {
      nome: 'Pasta fresca',
      // 1000 g farina + 4 uova (200 g) = 1,2 kg; resa 100%.
      composizione: [
        { materiaPrimaId: 'farina', sottoRicettaId: null, quantita: 1, unita: 'kg' },
        { materiaPrimaId: 'uova', sottoRicettaId: null, quantita: 4, unita: 'pz' },
      ],
      resaPercentuale: null,
      pesoPorzioneG: null,
    },
  ],
  [
    'lasagna',
    {
      nome: 'Lasagna',
      // 600 g pasta + 500 ml latte (515 g) = 1,115 kg; resa 80% ⇒ 0,892 kg; porzione 250 g.
      composizione: [
        { materiaPrimaId: null, sottoRicettaId: 'pasta', quantita: 600, unita: 'g' },
        { materiaPrimaId: 'latte', sottoRicettaId: null, quantita: 500, unita: 'ml' },
      ],
      resaPercentuale: 80,
      pesoPorzioneG: 250,
    },
  ],
  [
    'salata',
    {
      nome: 'Pasta salata',
      composizione: [
        { materiaPrimaId: null, sottoRicettaId: 'pasta', quantita: 1, unita: 'kg' },
        { materiaPrimaId: 'sale', sottoRicettaId: null, quantita: 10, unita: 'g' },
      ],
      resaPercentuale: null,
      pesoPorzioneG: null,
    },
  ],
]);
const dati: DatiCosto = { ricette, materie };

describe('F-207: costo delle ricette', () => {
  it('conversioni nell’unità del costo', () => {
    const uova = materie.get('uova');
    const latte = materie.get('latte');
    if (!uova || !latte) throw new Error('dati');
    expect(quantitaNellUnitaDelCosto(500, 'g', 'kg', uova)?.toString()).toBe('0.5');
    expect(quantitaNellUnitaDelCosto(150, 'g', 'pz', uova)?.toString()).toBe('3');
    expect(quantitaNellUnitaDelCosto(250, 'ml', 'l', latte)?.toString()).toBe('0.25');
    expect(quantitaNellUnitaDelCosto(1030, 'g', 'l', latte)?.toString()).toBe('1');
    expect(quantitaNellUnitaDelCosto(2, 'pz', 'kg', latte)).toBeNull();
  });

  it('costo al kg con pezzi, resa e semilavorati', () => {
    // Pasta: 0,80 + 4 × 0,25 = 1,80 € per 1,2 kg ⇒ 1,50 €/kg.
    expect(costoRicetta('pasta', dati).costoKg?.toString()).toBe('1.5');
    // Lasagna: 0,6 × 1,50 + 0,5 × 1,20 = 1,50 € per 0,892 kg.
    const l = costoRicetta('lasagna', dati);
    expect(l.mancanze).toEqual([]);
    expect(euroAiCentesimi(l.costoKg)).toBe(1.68);
  });

  it('dati mancanti elencati', () => {
    const s = costoRicetta('salata', dati);
    expect(s.mancanze).toEqual(['Sale']);
    expect(costoRicetta('inesistente', dati).costoKg).toBeNull();
  });
});

describe('F-207: food cost, margine e prezzo consigliato', () => {
  it('unità di vendita a pezzo con tutti i parametri', () => {
    const f = foodCost('lasagna', dati, {
      manodoperaKg: 2,
      energiaKg: 0.5,
      speseGeneraliPerc: 10,
      imballoPezzo: 0.3,
      etichettaPezzo: 0.05,
      margineObiettivoPerc: 60,
      ivaPerc: 10,
      prezzoAttuale: 5.5,
    });
    expect(f.unitaVendita).toBe('pz');
    // (1,6816… + 2 + 0,5) × 1,1 = 4,5997… €/kg; × 0,25 + 0,35 = 1,4999… €/pz.
    expect(euroAiCentesimi(f.costoKg)).toBe(4.6);
    expect(euroAiCentesimi(f.costoUnita)).toBe(1.5);
    // Netto 5,00 €: margine 70%, food cost 0,42/5 = 8,4%.
    expect(percentualeAlDecimo(f.margineRealePerc)).toBe(70);
    expect(percentualeAlDecimo(f.foodCostPerc)).toBe(8.4);
    // Consigliato: 1,50 / 0,4 × 1,1 = 4,125 → 4,12 €.
    expect(euroAiCentesimi(f.prezzoConsigliato)).toBe(4.12);
    expect(f.sottoObiettivo).toBe(false);
    expect(f.parametriMancanti).toEqual([]);
  });

  it('sotto obiettivo e parametri mancanti', () => {
    const f = foodCost('pasta', dati, {
      ...PARAMETRI_FOOD_COST_VUOTI,
      margineObiettivoPerc: 50,
      prezzoAttuale: 2.5,
    });
    expect(f.unitaVendita).toBe('kg');
    expect(euroAiCentesimi(f.costoUnita)).toBe(1.5);
    expect(percentualeAlDecimo(f.margineRealePerc)).toBe(40);
    expect(f.sottoObiettivo).toBe(true);
    expect(f.parametriMancanti).toContain('ivaPerc');
  });
});

describe('F-207: costo effettivo del lotto', () => {
  it('somma dei consumi sulla quantità prodotta, null se manca un costo', () => {
    expect(
      costoEffettivoLotto(
        [
          { quantita: 2, costoUnitario: 0.8 },
          { quantita: 10, costoUnitario: 0.25 },
        ],
        4,
      )?.toString(),
    ).toBe('1.025');
    expect(costoEffettivoLotto([{ quantita: 1, costoUnitario: null }], 4)).toBeNull();
    expect(costoEffettivoLotto([], 0)).toBeNull();
    expect(new Decimal(0.1).plus(0.2).toString()).toBe('0.3');
  });
});
