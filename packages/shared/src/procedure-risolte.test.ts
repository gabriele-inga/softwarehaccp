/** Contenuto salvato di una procedura risolto con i nomi (issue #186). */
import { describe, expect, it } from 'vitest';
import {
  schemaContenutoProcedura,
  sezioniVuote,
  type ContenutoProceduraGrezzo,
} from './procedure.js';
import { risolviContenutoProcedura } from './procedure-risolte.js';

const S1 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e41';
const S2 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e42';
const M = '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const M_SPARITO = '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e40';
const P1 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e41';
const P2 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e42';

const grezzo: ContenutoProceduraGrezzo = {
  titolo: 'Pulizia e sanificazione',
  tipologie: ['ristorante', 'tipologia-non-più-prevista'],
  sezioni: sezioniVuote(),
  sezioniPiano: ['prerequisiti', 'personalizzata', 'chiave-sconosciuta'],
  modelliRegistro: [M, M_SPARITO],
  puntiControllo: [P1, P2],
};
const collegamenti = {
  titoliPiano: new Map([['personalizzata', 'Sezione scritta dall’azienda']]),
  modelli: new Map([[M, { nome: 'Temperature' }]]),
  punti: new Map([
    [P1, { nome: 'Cella 1', sedeId: S1 }],
    [P2, { nome: 'Cella 2', sedeId: S2 }],
  ]),
};

describe('risolviContenutoProcedura', () => {
  it('risolve chiavi e id con i nomi e rispetta lo schema pubblico', () => {
    const c = risolviContenutoProcedura(grezzo, null, collegamenti);
    expect(schemaContenutoProcedura.parse(c)).toEqual(c);
    expect(c.tipologie).toEqual(['ristorante']);
    expect(c.sezioniPiano).toEqual([
      { chiave: 'prerequisiti', titolo: 'Programmi di prerequisiti' },
      { chiave: 'personalizzata', titolo: 'Sezione scritta dall’azienda' },
      { chiave: 'chiave-sconosciuta', titolo: 'chiave-sconosciuta' },
    ]);
    // I collegamenti non più visibili si omettono; l'aziendale vede i punti di tutte le sedi.
    expect(c.modelliRegistro).toEqual([{ id: M, nome: 'Temperature' }]);
    expect(c.puntiControllo.map((p) => p.nome)).toEqual(['Cella 1', 'Cella 2']);
  });

  it('procedura di sede: solo i punti di controllo della sua sede', () => {
    const c = risolviContenutoProcedura(grezzo, S1, collegamenti);
    expect(c.puntiControllo).toEqual([{ id: P1, nome: 'Cella 1', sedeId: S1 }]);
  });
});
