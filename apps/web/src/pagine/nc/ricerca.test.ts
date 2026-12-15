/** F-266: vista e filtri dell'elenco delle non conformità nell'URL. */
import { describe, expect, it } from 'vitest';
import { conFiltri, filtriElenco, ricercaNc, ricercaPulita } from './ricerca.js';

const G = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

describe('ricerca delle non conformità', () => {
  it('tiene solo i valori riconosciuti', () => {
    expect(
      ricercaNc({ al: '2026-01-31', dal: '2026-01-01', gravita: G, vista: 'tutte', altro: 1 }),
    ).toEqual({ vista: 'tutte', gravita: G, dal: '2026-01-01', al: '2026-01-31' });
    expect(ricercaNc({ vista: 'attive', gravita: 'alta', dal: '1/1/2026', al: true })).toEqual({});
  });

  it('senza vista l’API riceve solo le attive; «tutte» non filtra per stato', () => {
    expect(filtriElenco({})).toEqual({ stato: 'attive', gravita: '', dal: '', al: '' });
    expect(filtriElenco({ vista: 'tutte', gravita: G, dal: '2026-01-01' })).toEqual({
      stato: '',
      gravita: G,
      dal: '2026-01-01',
      al: '',
    });
  });

  it('la vista non è un filtro: «Togli i filtri» riguarda gravità e periodo', () => {
    expect(conFiltri({ vista: 'tutte' })).toBe(false);
    expect(conFiltri({ gravita: G })).toBe(true);
    expect(conFiltri({ al: '2026-01-31' })).toBe(true);
    expect(ricercaPulita({ vista: 'tutte', gravita: '', dal: '', al: '' })).toEqual({
      vista: 'tutte',
    });
    expect(ricercaPulita({ vista: 'attive', gravita: G })).toEqual({ gravita: G });
  });
});
