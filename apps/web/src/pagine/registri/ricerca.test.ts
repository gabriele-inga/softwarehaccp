/** F-266: filtri dello storico dei registri nell'URL. */
import { describe, expect, it } from 'vitest';
import { conFiltri, filtriPuliti, filtriStorico, ricercaRegistri } from './ricerca.js';

const P = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

describe('ricerca dei registri', () => {
  it('tiene solo i valori riconosciuti, in un ordine fisso', () => {
    expect(
      ricercaRegistri({
        offline: 'true',
        al: '2026-01-31',
        dal: '2026-01-01',
        esito: 'non_conforme',
        punto: P,
        tardive: true,
        altro: 'x',
      }),
    ).toEqual({
      punto: P,
      esito: 'non_conforme',
      dal: '2026-01-01',
      al: '2026-01-31',
      tardive: true,
      offline: true,
    });
    expect(Object.keys(ricercaRegistri({ al: '2026-01-31', esito: 'conforme' }))).toEqual([
      'esito',
      'al',
    ]);
  });

  it('scarta ciò che non è un id, un esito, un giorno o una casella accesa', () => {
    expect(
      ricercaRegistri({
        punto: 'frigo',
        esito: 'ottimo',
        dal: '01/01/2026',
        al: 20260131,
        tardive: 'false',
        offline: 1,
      }),
    ).toEqual({});
  });

  it('i filtri vuoti escono; le caselle arrivano all’API come testo', () => {
    const puliti = filtriPuliti({ punto: '', esito: undefined, dal: '2026-01-01', tardive: false });
    expect(puliti).toEqual({ dal: '2026-01-01' });
    expect(conFiltri(puliti)).toBe(true);
    expect(conFiltri({})).toBe(false);
    expect(filtriStorico({ esito: 'non_conforme', tardive: true, offline: true })).toEqual({
      esito: 'non_conforme',
      tardive: 'true',
      offline: 'true',
    });
    expect(filtriStorico({})).toEqual({});
  });
});
