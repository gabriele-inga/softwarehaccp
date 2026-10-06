import { describe, expect, it } from 'vitest';
import { disponiDiagramma, puntiFreccia } from './diagramma.js';

describe('diagramma delle fasi', () => {
  it('livelli dal percorso più lungo, posizioni salvate rispettate, frecce dai predecessori', () => {
    const d = disponiDiagramma([
      { id: 'a', precedenti: [] },
      { id: 'b', precedenti: ['a'] },
      { id: 'c', precedenti: ['a'] },
      { id: 'd', precedenti: ['b', 'c', 'a'] },
      { id: 'e', precedenti: [], posizione: { x: 900, y: 10 } },
    ]);
    const y = Object.fromEntries(d.nodi.map((n) => [n.id, n.y]));
    expect(y['a']).toBeLessThan(y['b'] ?? 0);
    expect(y['b']).toBe(y['c']);
    expect(y['d']).toBeGreaterThan(y['b'] ?? 0);
    expect(d.nodi.find((n) => n.id === 'e')).toEqual({ id: 'e', x: 900, y: 10 });
    expect(d.archi).toContainEqual({ da: 'a', a: 'd' });
    expect(d.archi).toHaveLength(5);
    expect(d.larghezza).toBeGreaterThan(900);
  });

  it('la freccia parte e arriva sui bordi dei nodi', () => {
    expect(puntiFreccia({ x: 0, y: 0 }, { x: 0, y: 200 })).toEqual({
      x1: 100,
      y1: 64,
      x2: 100,
      y2: 200,
    });
  });

  it('un ciclo (già vietato altrove) non blocca il calcolo', () => {
    expect(
      disponiDiagramma([
        { id: 'a', precedenti: ['b'] },
        { id: 'b', precedenti: ['a'] },
      ]).nodi,
    ).toHaveLength(2);
  });
});
