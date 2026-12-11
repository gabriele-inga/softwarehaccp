import { describe, expect, it } from 'vitest';
import {
  livelliCatena,
  schemaDatiComposizione,
  schemaDatiRicetta,
  trovaCiclo,
  type GrafoRicette,
} from './ricette.js';

const g = (archi: Record<string, string[]>): GrafoRicette => new Map(Object.entries(archi));

describe('trovaCiclo (F-300)', () => {
  it('grafo valido: nessun ciclo', () => {
    const grafo = g({ torta: ['crema', 'frolla'], crema: [], frolla: ['burro-chiarificato'] });
    expect(trovaCiclo(grafo, 'torta', ['crema', 'frolla'])).toBeNull();
    expect(trovaCiclo(grafo, 'pasticcino', ['crema', 'frolla'])).toBeNull();
  });

  it('auto-riferimento', () => {
    expect(trovaCiclo(g({}), 'a', ['a'])).toEqual(['a', 'a']);
  });

  it('ciclo diretto A → B → A', () => {
    expect(trovaCiclo(g({ b: ['a'] }), 'a', ['b'])).toEqual(['a', 'b', 'a']);
  });

  it('ciclo indiretto su 3 livelli, con il percorso', () => {
    const grafo = g({ b: ['c'], c: ['d'], d: ['a'] });
    expect(trovaCiclo(grafo, 'a', ['x', 'b'])).toEqual(['a', 'b', 'c', 'd', 'a']);
  });

  it('i vecchi figli di A non contano: si valuta la composizione nuova', () => {
    const grafo = g({ a: ['b'], b: [] });
    expect(trovaCiclo(grafo, 'b', ['a'])).toEqual(['b', 'a', 'b']);
    expect(trovaCiclo(grafo, 'a', [])).toBeNull();
  });

  it('diamante (stesso semilavorato in due rami) non è un ciclo', () => {
    const grafo = g({ b: ['d'], c: ['d'], d: [] });
    expect(trovaCiclo(grafo, 'a', ['b', 'c'])).toBeNull();
  });

  it('esempi casuali: su un ordine topologico un arco in avanti non crea mai cicli, uno all’indietro sempre', () => {
    let seme = 42;
    const caso = () => {
      seme = (seme * 1103515245 + 12345) % 2 ** 31;
      return seme / 2 ** 31;
    };
    for (let prova = 0; prova < 200; prova++) {
      const n = 2 + Math.floor(caso() * 12);
      const nodi = Array.from({ length: n }, (_, i) => `r${String(i)}`);
      const archi: Record<string, string[]> = {};
      // Archi solo da i a j > i: grafo aciclico; la catena r0 → r1 → … garantisce il percorso.
      for (let i = 0; i < n; i++)
        archi[nodi[i] ?? ''] = nodi.filter((_, j) => j === i + 1 || (j > i && caso() < 0.3));
      const grafo = g(archi);
      const i = Math.floor(caso() * (n - 1));
      const j = i + 1 + Math.floor(caso() * (n - 1 - i));
      const da = nodi[i] ?? '';
      const a = nodi[j] ?? '';
      expect(trovaCiclo(grafo, da, [...(archi[da] ?? []), a])).toBeNull();
      const ciclo = trovaCiclo(grafo, a, [...(archi[a] ?? []), da]);
      expect(ciclo?.[0]).toBe(a);
      expect(ciclo?.at(-1)).toBe(a);
    }
  });
});

describe('livelliCatena (F-300)', () => {
  it('ricetta senza semilavorati: 1 livello', () => {
    expect(livelliCatena(g({}), 'a', [])).toBe(1);
  });

  it('conta antenati e discendenti', () => {
    // prodotto → a → b → c ; a riceve anche d → e
    const grafo = g({ prodotto: ['a'], b: ['c'], d: ['e'] });
    expect(livelliCatena(grafo, 'a', ['b', 'd'])).toBe(4);
  });

  it('i vecchi figli della ricetta modificata non contano', () => {
    const grafo = g({ a: ['b'], b: ['c'], c: ['d'] });
    expect(livelliCatena(grafo, 'a', [])).toBe(1);
  });
});

describe('schemi (F-300)', () => {
  it('composizione: materia prima o sotto-ricetta, unità ammesse, quantità > 0', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(
      schemaDatiComposizione.safeParse({
        righe: [
          { materiaPrimaId: id, quantita: 250, unita: 'g' },
          { sottoRicettaId: id, quantita: 1, unita: 'kg' },
        ],
      }).success,
    ).toBe(true);
    for (const riga of [
      { materiaPrimaId: id, quantita: 0, unita: 'g' },
      { materiaPrimaId: id, quantita: 1, unita: 'tazza' },
      { quantita: 1, unita: 'g' },
    ])
      expect(
        schemaDatiComposizione.safeParse({ righe: [riga] }).success,
        JSON.stringify(riga),
      ).toBe(false);
  });

  it('resa e porzione facoltative, senza default', () => {
    const r = schemaDatiRicetta.parse({ nome: 'Crema' });
    expect(r.resaPercentuale).toBeUndefined();
    expect(r.pesoPorzioneG).toBeUndefined();
    expect(schemaDatiRicetta.safeParse({ nome: 'Crema', resaPercentuale: 0 }).success).toBe(false);
  });
});
