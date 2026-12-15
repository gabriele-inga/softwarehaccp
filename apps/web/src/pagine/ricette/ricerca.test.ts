import { describe, expect, it } from 'vitest';
import {
  ricercaAllergeni,
  ricercaContaminazioni,
  ricercaGiacenze,
  ricercaRicette,
  ricercaSchedeMaterie,
} from './ricerca.js';

describe('ricerca degli elenchi di «Prodotti» nell’URL (F-270)', () => {
  it('tiene solo i valori riconosciuti', () => {
    expect(ricercaRicette({ stato: 'disattivate', tipo: 'prodotto', cerca: 'pane', x: 1 })).toEqual(
      {
        cerca: 'pane',
        tipo: 'prodotto',
        stato: 'disattivate',
      },
    );
    expect(ricercaRicette({ stato: 'altro', tipo: '', cerca: '  ' })).toEqual({});
    expect(ricercaSchedeMaterie({ mancanti: true, cerca: 145 })).toEqual({
      cerca: '145',
      mancanti: true,
    });
    expect(ricercaSchedeMaterie({ mancanti: 'si' })).toEqual({});
    expect(ricercaAllergeni({ vista: 'menu', tipo: 'semilavorato' })).toEqual({
      tipo: 'semilavorato',
      vista: 'menu',
    });
    expect(ricercaAllergeni({ vista: 'matrice' })).toEqual({});
    expect(ricercaContaminazioni({ tipo: 'allergene' })).toEqual({ tipo: 'allergene' });
    expect(ricercaContaminazioni({ tipo: 'prodotto' })).toEqual({});
    expect(ricercaGiacenze({ vista: 'chiuse' })).toEqual({ vista: 'chiuse' });
    expect(ricercaGiacenze({ vista: 'aperte' })).toEqual({});
  });
});
