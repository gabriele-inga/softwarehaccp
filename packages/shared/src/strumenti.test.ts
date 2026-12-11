import { describe, expect, it } from 'vitest';
import { statoStrumento, strumentoDaVerificare, valutaVerifica } from './strumenti.js';

// ESEMPIO – valore dimostrativo: tolleranze usate solo per provare il calcolo.
describe('valutaVerifica (F-221)', () => {
  it('scostamento e esito sulla tolleranza, estremo incluso', () => {
    expect(valutaVerifica(0, 0.5, 0.5)).toEqual({ scostamento: 0.5, esito: 'entro_tolleranza' });
    expect(valutaVerifica(3, 4.8, 1)).toEqual({ scostamento: 1.8, esito: 'fuori_tolleranza' });
    expect(valutaVerifica(0, -0.8, 0.5)).toEqual({ scostamento: -0.8, esito: 'fuori_tolleranza' });
    // Nessun errore di virgola mobile sull'estremo.
    expect(valutaVerifica(0.1, 0.3, 0.2).esito).toBe('entro_tolleranza');
  });

  it('senza tolleranza o senza valori nessun esito calcolato', () => {
    expect(valutaVerifica(0, 0.2, null)).toEqual({ scostamento: 0.2, esito: null });
    expect(valutaVerifica(null, 0.2, 1)).toEqual({ scostamento: null, esito: null });
  });
});

describe('statoStrumento (F-221)', () => {
  const base = {
    prossimaVerificaIl: null as string | null,
    preavvisoGiorni: null as number | null,
    ultimoEsito: null as 'entro_tolleranza' | 'fuori_tolleranza' | null,
  };
  it('stati derivati', () => {
    const oggi = '2026-12-11';
    expect(statoStrumento(base, oggi)).toBe('non_programmato');
    expect(statoStrumento({ ...base, prossimaVerificaIl: '2026-12-10' }, oggi)).toBe('scaduto');
    expect(
      statoStrumento({ ...base, prossimaVerificaIl: '2027-01-05', preavvisoGiorni: 30 }, oggi),
    ).toBe('in_scadenza');
    expect(statoStrumento({ ...base, prossimaVerificaIl: '2027-06-01' }, oggi)).toBe('in_corso');
    expect(
      statoStrumento(
        { ...base, prossimaVerificaIl: '2027-06-01', ultimoEsito: 'fuori_tolleranza' },
        oggi,
      ),
    ).toBe('fuori_tolleranza');
    expect(strumentoDaVerificare('scaduto')).toBe(true);
    expect(strumentoDaVerificare('in_scadenza')).toBe(false);
  });
});
