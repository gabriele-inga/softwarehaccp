import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ricercaElenco, useRicercaElenco } from './ricerca-elenco.js';

describe('ricerca degli elenchi nell\u2019URL (F-270)', () => {
  it('tiene solo testo e stato, senza valori vuoti', () => {
    expect(ricercaElenco({ cerca: 'sonda', stato: 'scaduto', altro: 1 })).toEqual({
      cerca: 'sonda',
      stato: 'scaduto',
    });
    expect(ricercaElenco({ cerca: 145 })).toEqual({ cerca: '145' });
    expect(ricercaElenco({ cerca: '  ', stato: '' })).toEqual({});
    expect(ricercaElenco({ cerca: ['a'], stato: {} })).toEqual({});
  });

  it('parte dall\u2019URL e lo riscrive a ogni cambio', () => {
    const scrivi = vi.fn();
    const { result } = renderHook(() => useRicercaElenco({ cerca: 'frigo' }, scrivi));
    expect(result.current.cerca).toBe('frigo');
    act(() => {
      result.current.cambia({ stato: 'scaduto' });
    });
    expect(scrivi).toHaveBeenLastCalledWith({ cerca: 'frigo', stato: 'scaduto' });
    act(() => {
      result.current.cambia({ cerca: '' });
    });
    expect(scrivi).toHaveBeenLastCalledWith({ stato: 'scaduto' });
    expect(result.current.cerca).toBe('');
  });
});
