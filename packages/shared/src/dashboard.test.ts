/** Indice di completamento (F-073, Q-025): casi limite. */
import { describe, expect, it } from 'vitest';
import { indiceCompletamento } from './dashboard.js';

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
