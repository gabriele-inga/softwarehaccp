/** F-286: dai nodi piatti dell'albero di tracciabilità ai rami annidati. */
import { describe, expect, it } from 'vitest';
import { annida, type Ramo } from './albero.js';

interface Voce {
  id: string;
  padreId: string;
}
const forma = (rami: Ramo<Voce>[]): unknown => rami.map((r) => [r.id, forma(r.figli)]);

describe('annida', () => {
  it('mette ogni voce sotto il suo padre, a partire dall’origine', () => {
    const voci = [
      { id: 'base', padreId: 'origine' },
      { id: 'sugo', padreId: 'base' },
      { id: 'pizza', padreId: 'sugo' },
      { id: 'altro', padreId: 'origine' },
    ];
    expect(forma(annida(voci, 'origine'))).toEqual([
      ['base', [['sugo', [['pizza', []]]]]],
      ['altro', []],
    ]);
  });

  it('ripete sotto ogni padre il lotto usato due volte', () => {
    const voci = [
      { id: 'crema', padreId: 'origine' },
      { id: 'impasto', padreId: 'origine' },
      { id: 'burro', padreId: 'crema' },
      { id: 'burro', padreId: 'impasto' },
    ];
    expect(forma(annida(voci, 'origine'))).toEqual([
      ['crema', [['burro', []]]],
      ['impasto', [['burro', []]]],
    ]);
  });

  it('non perde le voci senza padre noto e non gira in tondo', () => {
    const voci = [
      { id: 'orfano', padreId: 'sconosciuto' },
      { id: 'a', padreId: 'origine' },
      { id: 'b', padreId: 'a' },
      { id: 'a', padreId: 'b' },
      { id: 'solo', padreId: 'solo' },
    ];
    expect(forma(annida(voci, 'origine'))).toEqual([
      ['orfano', []],
      ['a', [['b', []]]],
      ['solo', []],
    ]);
  });
});
