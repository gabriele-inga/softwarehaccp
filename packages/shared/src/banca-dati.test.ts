/** Banca dati degli ingredienti (F-313, F-293): conversione dei valori, fonti e testo di ricerca. */
import { describe, expect, it } from 'vitest';
import {
  fonteConValoriModificati,
  fonteNutrientiBancaDati,
  fonteNutrientiCiqual,
  nutrientiDaBancaDati,
  testoRicerca,
} from './banca-dati.js';

describe('banca dati Ciqual', () => {
  it('tracce → 0, «<» → limite, non pubblicati assenti; conversioni elencate', () => {
    expect(
      nutrientiDaBancaDati({
        fonte: 'ciqual',
        codice: '9410',
        nome: 'Farine',
        altroNome: 'Flour',
        categoria: null,
        riferimento: '100g',
        valori: {
          proteine: { valore: 10.3, nota: null },
          sale: { valore: 0.13, nota: 'minore' },
          zuccheri: { valore: 0, nota: 'tracce' },
        },
      }),
    ).toEqual({
      nutrienti: { zuccheri: 0, proteine: 10.3, sale: 0.13 },
      convertiti: ['zuccheri', 'sale'],
    });
  });

  it('fonte con citazione, versione e codice entro 200 caratteri', () => {
    const f = fonteNutrientiCiqual('9410');
    expect(f).toContain('Anses. 2025. Table de composition nutritionnelle des aliments Ciqual');
    expect(f).toContain('codice 9410');
    expect(f.length).toBeLessThanOrEqual(200);
  });

  it('fonte svizzera con autore, titolo, versione, codice e collegamento entro 200 caratteri', () => {
    const f = fonteNutrientiBancaDati({ fonte: 'usav', codice: '14297' });
    expect(f).toBe(
      'Ufficio federale della sicurezza alimentare e di veterinaria (USAV), Banca dati svizzera dei valori nutritivi V 7.1 (01.07.2026), ID 14297, https://naehrwertdaten.ch/it/',
    );
    expect(f.length).toBeLessThanOrEqual(200);
    expect(fonteNutrientiBancaDati({ fonte: 'ciqual', codice: '9410' })).toBe(
      fonteNutrientiCiqual('9410'),
    );
  });

  it('valori modificati: segnati una volta sola e solo sulle fonti della banca dati', () => {
    for (const fonte of ['usav', 'ciqual'] as const) {
      const f = fonteNutrientiBancaDati({ fonte, codice: '14297' });
      const m = fonteConValoriModificati(f);
      expect(m).toBe(`${f} — valori modificati`);
      expect(m.length).toBeLessThanOrEqual(200);
      expect(fonteConValoriModificati(m)).toBe(m);
    }
    expect(fonteConValoriModificati('Scheda tecnica del fornitore')).toBe(
      'Scheda tecnica del fornitore',
    );
    expect(fonteConValoriModificati('')).toBe('');
  });

  it('testo di ricerca senza accenti e punteggiatura', () => {
    expect(testoRicerca('Farine de blé, T110')).toBe('farine de ble t110');
  });
});
