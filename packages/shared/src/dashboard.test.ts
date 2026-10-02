/** Indice di completamento (F-073, Q-025): casi limite. */
import { describe, expect, it } from 'vitest';
import { indiceCompletamento, inizioIntervallo, intervalliAndamento } from './dashboard.js';

describe('indice di completamento', () => {
  it('eseguiti nella finestra su attesi, per difetto; nessun attesa ⇒ null', () => {
    expect(indiceCompletamento(0, 0)).toBeNull();
    expect(indiceCompletamento(40, 38)).toBe(95);
    expect(indiceCompletamento(3, 2)).toBe(66);
    expect(indiceCompletamento(1000, 999)).toBe(99);
    expect(indiceCompletamento(5, 5)).toBe(100);
    expect(indiceCompletamento(2, 0)).toBe(0);
    // Mai oltre il 100 %.
    expect(indiceCompletamento(2, 3)).toBe(100);
  });
});

describe('intervalli dell’andamento (F-074)', () => {
  it('inizio di giorno, settimana (lunedì) e mese', () => {
    expect(inizioIntervallo('2026-10-02', 'giorno')).toBe('2026-10-02');
    expect(inizioIntervallo('2026-10-02', 'settimana')).toBe('2026-09-28');
    expect(inizioIntervallo('2026-10-04', 'settimana')).toBe('2026-09-28');
    expect(inizioIntervallo('2026-09-28', 'settimana')).toBe('2026-09-28');
    expect(inizioIntervallo('2026-10-31', 'mese')).toBe('2026-10-01');
  });
  it('ultimi n intervalli dal più vecchio, anche a cavallo d’anno', () => {
    expect(intervalliAndamento('2026-03-01', 'giorno', 3)).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ]);
    expect(intervalliAndamento('2026-10-02', 'settimana', 2)).toEqual(['2026-09-21', '2026-09-28']);
    expect(intervalliAndamento('2026-01-15', 'mese', 3)).toEqual([
      '2025-11-01',
      '2025-12-01',
      '2026-01-01',
    ]);
  });
});
