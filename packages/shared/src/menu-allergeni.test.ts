/** F-320: piatti del menu dalle ricette e testo canonico dell'impronta. */
import { describe, expect, it } from 'vitest';
import { piattiMenu, schemaDatiMenuAllergeni, testoImprontaMenu } from './menu-allergeni.js';

const R = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const M = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const grafo = (allergeni: string[]) => ({
  ricette: [
    {
      id: R,
      nome: 'Pizza',
      tipo: 'prodotto',
      attiva: true,
      resaPercentuale: null,
      pesoPorzioneG: null,
      porzioniPerRicetta: null,
    },
  ],
  righe: [{ ricettaId: R, materiaPrimaId: M, sottoRicettaId: null, quantita: 1, unita: 'g' }],
  materie: [
    {
      id: M,
      nome: 'Farina',
      scheda: {
        nutrienti: {},
        riferimentoNutrienti: '100g',
        pesoUnitarioG: null,
        densitaGMl: null,
        allergeni,
        tracce: [],
      },
    },
  ],
});

describe('menu allergeni (F-320)', () => {
  it('piatti con allergeni, ricette sconosciute incomplete', () => {
    const p = piattiMenu(
      [
        { ricettaId: R, sostituzioni: 'riso' },
        { ricettaId: M, sostituzioni: null },
      ],
      grafo(['glutine']),
    );
    expect(p[0]).toMatchObject({ nome: 'Pizza', contiene: ['glutine'], completo: true });
    expect(p[1]).toMatchObject({ nome: '', completo: false });
  });
  it("l'impronta cambia con gli allergeni e con le sostituzioni, non da sola", () => {
    const m = { nome: 'Carta', note: null };
    const a = testoImprontaMenu(
      m,
      piattiMenu([{ ricettaId: R, sostituzioni: null }], grafo(['glutine'])),
    );
    expect(
      testoImprontaMenu(m, piattiMenu([{ ricettaId: R, sostituzioni: null }], grafo(['glutine']))),
    ).toBe(a);
    expect(
      testoImprontaMenu(m, piattiMenu([{ ricettaId: R, sostituzioni: null }], grafo(['uova']))),
    ).not.toBe(a);
    expect(
      testoImprontaMenu(m, piattiMenu([{ ricettaId: R, sostituzioni: 'x' }], grafo(['glutine']))),
    ).not.toBe(a);
  });
  it('piatto ripetuto rifiutato', () => {
    expect(
      schemaDatiMenuAllergeni.safeParse({ nome: 'X', voci: [{ ricettaId: R }, { ricettaId: R }] })
        .success,
    ).toBe(false);
  });
});
