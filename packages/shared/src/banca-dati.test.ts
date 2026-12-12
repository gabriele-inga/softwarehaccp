/** Banca dati degli ingredienti (F-313): conversione dei valori e testo di ricerca. */
import { describe, expect, it } from 'vitest';
import { fonteNutrientiCiqual, nutrientiDaBancaDati, testoRicerca } from './banca-dati.js';

describe('banca dati Ciqual', () => {
  it('tracce → 0, «<» → limite, non pubblicati assenti; conversioni elencate', () => {
    expect(
      nutrientiDaBancaDati({
        codice: '9410',
        nomeFr: 'Farine',
        nomeEn: 'Flour',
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

  it('testo di ricerca senza accenti e punteggiatura', () => {
    expect(testoRicerca('Farine de blé, T110')).toBe('farine de ble t110');
  });
});
