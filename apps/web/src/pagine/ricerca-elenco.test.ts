/** F-270: ricerca e filtri degli elenchi nell'indirizzo. */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ricercaFinestra } from '../finestre.js';
import { ricercaStatistiche } from './lotti/ricerca.js';
import { ricercaElenco, useRicercaElenco } from './ricerca-elenco.js';

describe('ricercaElenco', () => {
  it('tiene solo ciò che è scritto e scarta il resto', () => {
    expect(ricercaElenco({ cerca: 'frigo', stato: 'scaduti', casella: true, altro: 1 })).toEqual({
      cerca: 'frigo',
      stato: 'scaduti',
      casella: true,
    });
    expect(ricercaElenco({ cerca: '  ', stato: '', casella: 'true' })).toEqual({});
    // Un numero scritto a mano nell'indirizzo resta cercabile.
    expect(ricercaElenco({ cerca: 145, stato: { a: 1 } })).toEqual({ cerca: '145' });
  });

  it('a ogni cambio aggiorna subito i filtri e riscrive l’indirizzo', () => {
    const scrivi = vi.fn();
    const { result } = renderHook(() => useRicercaElenco({ cerca: 'sonda' }, scrivi));
    expect(result.current).toMatchObject({ cerca: 'sonda', stato: '', casella: false });
    act(() => {
      result.current.cambia({ stato: 'tutti', casella: true });
    });
    expect(result.current).toMatchObject({ cerca: 'sonda', stato: 'tutti', casella: true });
    expect(scrivi).toHaveBeenLastCalledWith({ cerca: 'sonda', stato: 'tutti', casella: true });
    act(() => {
      result.current.cambia({ cerca: '', stato: '', casella: false });
    });
    expect(scrivi).toHaveBeenLastCalledWith({});
  });
});

describe('ricercaStatistiche', () => {
  it('periodo rapido o due date, mai insieme; i valori sconosciuti si ignorano', () => {
    const date = { dal: '2026-11-01', al: '2026-11-30' };
    expect(ricercaStatistiche({ ...date })).toEqual(date);
    expect(ricercaStatistiche({ periodo: 'inventato', tipo: 'inventato' })).toEqual({});
  });
});

describe('ricercaFinestra', () => {
  it('accetta solo le finestre che esistono', () => {
    expect(ricercaFinestra({ finestra: 'profilo' })).toEqual({ finestra: 'profilo' });
    expect(ricercaFinestra({ finestra: 'altro' }).finestra).toBeUndefined();
    expect(ricercaFinestra({})).toEqual({});
  });
});
