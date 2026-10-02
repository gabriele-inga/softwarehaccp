import { describe, expect, it } from 'vitest';
import { schemaMatriceRischio, valutaMatrice, type MatriceRischio } from './pericoli.js';

// ESEMPIO – da definire dal consulente HACCP: assi, livelli e soglie servono solo alla prova.
const livelli = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ valore: i + 1, etichetta: `L${String(i + 1)}` }));
const prodotto: MatriceRischio = {
  nome: 'Prova 3×3',
  assi: [
    { chiave: 'probabilita', etichetta: 'Probabilità', livelli: livelli(3) },
    { chiave: 'gravita', etichetta: 'Gravità', livelli: livelli(3) },
  ],
  operazione: 'prodotto',
  soglie: [
    { da: 0, etichetta: 'A', colore: 'verde' },
    { da: 4, etichetta: 'B', colore: 'giallo' },
    { da: 6, etichetta: 'C', colore: 'rosso' },
  ],
};

describe('matrice del rischio (F-062)', () => {
  it('prodotto con soglie: la più alta raggiunta, estremi compresi', () => {
    expect(valutaMatrice(prodotto, { probabilita: 1, gravita: 3 })).toEqual({
      punteggio: 3,
      soglia: { etichetta: 'A', colore: 'verde' },
    });
    expect(valutaMatrice(prodotto, { probabilita: 2, gravita: 2 })?.soglia?.etichetta).toBe('B');
    expect(valutaMatrice(prodotto, { probabilita: 3, gravita: 2 })?.soglia?.etichetta).toBe('C');
  });

  it('somma, tre assi e soglie che non partono da zero', () => {
    const somma: MatriceRischio = {
      nome: 'Somma',
      assi: [
        { chiave: 'a', etichetta: 'A', livelli: livelli(5) },
        { chiave: 'b', etichetta: 'B', livelli: livelli(5) },
        {
          chiave: 'c',
          etichetta: 'C',
          livelli: [
            { valore: 0, etichetta: 'no' },
            { valore: 10, etichetta: 'sì' },
          ],
        },
      ],
      operazione: 'somma',
      soglie: [{ da: 12, etichetta: 'Alto', colore: 'arancione' }],
    };
    expect(valutaMatrice(somma, { a: 1, b: 2, c: 0 })).toEqual({ punteggio: 3, soglia: null });
    expect(valutaMatrice(somma, { a: 1, b: 2, c: 10 })).toEqual({
      punteggio: 13,
      soglia: { etichetta: 'Alto', colore: 'arancione' },
    });
  });

  it('valutazione incompleta o con livelli inesistenti: nessun valore', () => {
    expect(valutaMatrice(prodotto, { probabilita: 2 })).toBeNull();
    expect(valutaMatrice(prodotto, { probabilita: 2, gravita: 7 })).toBeNull();
  });

  it('configurazioni non valide rifiutate', () => {
    expect(schemaMatriceRischio.safeParse(prodotto).success).toBe(true);
    const asse = prodotto.assi[0];
    if (!asse) throw new Error('asse mancante');
    expect(schemaMatriceRischio.safeParse({ ...prodotto, assi: [asse, asse] }).success).toBe(false);
    expect(
      schemaMatriceRischio.safeParse({
        ...prodotto,
        assi: [{ ...asse, livelli: [{ valore: 1, etichetta: 'x' }] }],
      }).success,
    ).toBe(false);
  });
});
