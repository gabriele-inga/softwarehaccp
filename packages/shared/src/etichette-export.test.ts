/** Bozza di etichetta per l'esportazione (F-310): arrotondamenti, «Contains», mancanze. */
import { describe, expect, it } from 'vitest';
import type { CodiceAllergene } from './dati-normativi/allergeni-ue.js';
import { ETICHETTA_VUOTA } from './etichetta.js';
import {
  arrotondaExport,
  componiEtichettaExport,
  MERCATI_ETICHETTA,
  MERCATI_EXPORT,
} from './etichette-export.js';
import type { Nutrienti } from './materie-prime.js';

const regola = (mercato: 'usa' | 'canada' | 'anz', nome: string) => {
  const r = MERCATI_ETICHETTA[mercato].pannello.righe.find((x) => x.nome === nome);
  if (!r) throw new Error(nome);
  return r.regola;
};
const testo = (mercato: 'usa' | 'canada' | 'anz', nome: string, v: number) =>
  arrotondaExport(regola(mercato, nome), v).testo;

describe('arrotondamenti (21 CFR 101.9(c), B.01.401, Std 1.2.8—7)', () => {
  it('Stati Uniti: calorie, grassi, sodio, grammi e colesterolo', () => {
    expect(testo('usa', 'Calories', 4.9)).toBe('0');
    expect(testo('usa', 'Calories', 47.5)).toBe('50');
    expect(testo('usa', 'Calories', 50)).toBe('50');
    expect(testo('usa', 'Calories', 52)).toBe('50');
    expect(testo('usa', 'Calories', 156)).toBe('160');
    expect(testo('usa', 'Total Fat', 0.49)).toBe('0');
    expect(testo('usa', 'Total Fat', 2.3)).toBe('2.5');
    expect(testo('usa', 'Total Fat', 7.4)).toBe('7');
    expect(testo('usa', 'Sodium', 4)).toBe('0');
    expect(testo('usa', 'Sodium', 138)).toBe('140');
    expect(testo('usa', 'Sodium', 143)).toBe('140');
    expect(testo('usa', 'Sodium', 146)).toBe('150');
    expect(testo('usa', 'Protein', 0.7)).toBe('less than 1 g');
    expect(testo('usa', 'Protein', 0.3)).toBe('0');
    expect(testo('usa', 'Protein', 3.5)).toBe('4');
    expect(testo('usa', 'Cholesterol', 3)).toBe('less than 5 mg');
  });

  it('Canada: decimi sotto 0,5 g, potassio e ferro a passi', () => {
    expect(testo('canada', 'Calories', 3.4)).toBe('3');
    expect(testo('canada', 'Fat', 0.34)).toBe('0.3');
    expect(testo('canada', 'Fat', 5)).toBe('5');
    expect(testo('canada', 'Carbohydrate', 0.4)).toBe('0');
    expect(testo('canada', 'Protein', 0.44)).toBe('0.4');
    expect(testo('canada', 'Sodium', 3.2)).toBe('3');
    expect(testo('canada', 'Potassium', 130)).toBe('125');
    expect(testo('canada', 'Iron', 1.1)).toBe('1');
    expect(testo('canada', 'Iron', 1.2)).toBe('1.25');
  });

  it('ANZ: non più di tre cifre significative', () => {
    expect(testo('anz', 'Energy', 1234.6)).toBe('1230');
    expect(testo('anz', 'Protein', 12.345)).toBe('12.3');
    expect(testo('anz', 'Sodium', 0)).toBe('0');
  });
});

const materia = (nome: string, allergeni: CodiceAllergene[] | null, nutrienti: Nutrienti) => ({
  nome,
  allergeni,
  tracce: [],
  nutrienti,
  riferimentoNutrienti: '100g' as const,
  pesoUnitarioG: null,
  densitaGMl: null,
});
const pieni: Nutrienti = {
  energia_kj: 1500,
  energia_kcal: 360,
  grassi: 10,
  grassi_saturi: 5,
  carboidrati: 60,
  zuccheri: 20,
  fibre: 2,
  proteine: 8,
  sale: 0.5,
};
const materie = new Map([
  ['farina', materia('Farina di frumento', ['glutine'], pieni)],
  ['burro', materia('Burro', ['latte'], pieni)],
  ['mandorle', materia('Mandorle', ['frutta_guscio'], pieni)],
  ['sedano', materia('Sedano', ['sedano'], pieni)],
  ['zucchero', materia('Zucchero', null, pieni)],
]);
const riga = (id: string, quantita: number) => ({
  materiaPrimaId: id,
  sottoRicettaId: null,
  quantita,
  unita: 'g' as const,
});
const ricette = (pesoPorzioneG: number | null, righe = ['farina', 'burro', 'mandorle', 'sedano']) =>
  new Map([
    [
      'biscotto',
      {
        nome: 'Biscotto',
        righe: righe.map((r) => riga(r, 25)),
        resaPercentuale: null,
        pesoPorzioneG,
        porzioniPerRicetta: null,
      },
    ],
  ]);

describe('componiEtichettaExport', () => {
  it('Stati Uniti: «Contains» con specie da precisare, sedano escluso, %DV', () => {
    const e = componiEtichettaExport('biscotto', ricette(30), materie, ETICHETTA_VUOTA, 'usa');
    expect(e.denominazione).toBe('Biscotto');
    expect(e.contiene).toEqual({
      titolo: 'Contains',
      voci: [
        { nome: 'Wheat', specifica: 'cereale' },
        { nome: 'Milk', specifica: null },
        { nome: 'Tree nuts', specifica: 'frutta_guscio' },
      ],
    });
    expect(e.nonPrevisti).toEqual(['sedano']);
    expect(e.pannello.titolo).toBe('Nutrition Facts');
    expect(e.pannello.porzioneG).toBe(30);
    const per = Object.fromEntries(e.pannello.righe.map((r) => [r.nome, r]));
    // 30 g: grassi 3 g (passo 0,5 sotto 5 g); 3/78 = 3,8% → 4%.
    expect(per['Total Fat']?.valori).toEqual(['3 g']);
    expect(per['Total Fat']?.percentuale).toBe('4%');
    // Sodio: 0,15 g di sale × 400 = 60 mg.
    expect(per.Sodium?.valori).toEqual(['60 mg']);
    expect(per.Sodium?.percentuale).toBe('3%');
    // Mai 0 per ciò che il software non conosce.
    expect(per['Trans Fat']?.valori).toEqual([null]);
    expect(per.Cholesterol?.percentuale).toBeNull();
    const codici = e.mancanze.map((m) => m.codice);
    expect(codici).toEqual(['traduzione', 'nutrienti_assenti', 'specificare']);
    expect(e.mancanze.find((m) => m.codice === 'specificare')?.dettagli).toEqual([
      'cereale',
      'frutta_guscio',
    ]);
  });

  it('Canada: francese, senape e solfiti previsti, %VQ di saturi + trans da completare', () => {
    const e = componiEtichettaExport('biscotto', ricette(30), materie, ETICHETTA_VUOTA, 'canada');
    expect(e.mancanze.map((m) => m.codice)).toContain('francese');
    const sat = e.pannello.righe.find((r) => r.nome === 'Saturated');
    expect(sat?.conVd).toBe(true);
    expect(sat?.percentuale).toBeNull();
    expect(e.pannello.titolo).toBe('Nutrition Facts / Valeur nutritive');
  });

  it('ANZ: colonne per porzione e per 100 g, energia in kJ (Cal), senza porzione da completare', () => {
    const e = componiEtichettaExport('biscotto', ricette(null), materie, ETICHETTA_VUOTA, 'anz');
    expect(e.pannello.colonne).toEqual(['porzione', '100g']);
    expect(e.pannello.vd).toBe(false);
    const energia = e.pannello.righe[0];
    expect(energia?.valori[0]).toBeNull();
    expect(energia?.valori[1]).toMatch(/^\d+ kJ \(\d+ Cal\)$/);
    expect(e.mancanze.map((m) => m.codice)).toContain('porzione');
    expect(e.contiene?.voci.map((v) => v.nome)).toEqual(['wheat', 'milk', 'tree nut']);
    expect(e.nonPrevisti).toEqual(['sedano']);
  });

  it('allergeni non indicati e nutrienti incompleti finiscono tra le mancanze', () => {
    const e = componiEtichettaExport(
      'biscotto',
      ricette(30, ['farina', 'zucchero']),
      new Map([...materie, ['zucchero', materia('Zucchero', null, {})]]),
      ETICHETTA_VUOTA,
      'usa',
    );
    const per = Object.fromEntries(e.mancanze.map((m) => [m.codice, m.dettagli]));
    expect(per.allergeni_non_indicati).toEqual(['Zucchero']);
    expect(per.nutrienti_incompleti).toContain('Calories');
    expect(e.pannello.righe[0]?.valori).toEqual([null]);
  });

  it('ogni mercato ha una voce per ciascuno dei 14 allergeni UE', () => {
    for (const m of MERCATI_EXPORT)
      expect(Object.keys(MERCATI_ETICHETTA[m].allergeni)).toHaveLength(14);
  });
});
