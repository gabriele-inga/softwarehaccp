import { describe, expect, it } from 'vitest';
import { pdfAllergeniMenu, pdfMatriceAllergeni } from './index.js';

describe('pdf della matrice allergeni (F-303)', () => {
  it('prodotti e semilavorati, X e T, nomi escapati, incompleti segnati', () => {
    const d = pdfMatriceAllergeni(
      { azienda: 'Pasticceria' },
      {
        allergeni: [
          { codice: 'glutine', nome: 'Cereali contenenti glutine' },
          { codice: 'latte', nome: 'Latte' },
        ],
        righe: [
          {
            nome: 'Torta <al latte>',
            tipo: 'prodotto',
            contiene: ['latte'],
            tracce: ['glutine'],
            completo: true,
          },
          { nome: 'Crema', tipo: 'semilavorato', contiene: [], tracce: [], completo: false },
        ],
      },
      new Date(),
    );
    expect(d.html).toContain('<h2>Prodotti</h2>');
    expect(d.html).toContain('<h2>Semilavorati</h2>');
    expect(d.html).toContain(
      '<tr><td>Torta &lt;al latte&gt;</td><td class="c">T</td><td class="c">X</td></tr>',
    );
    expect(d.html).toContain('<tr><td>Crema *</td><td></td><td></td></tr>');
    expect(d.html).toContain('dati incompleti');
    expect(d.html).not.toMatch(/conform[ei]/i);
  });
});

describe('pdf del cartello e della scheda allergeni (F-320)', () => {
  const dati = {
    menu: 'Carta <estiva>',
    note: null,
    versione: 2,
    stampatoIl: '2026-12-11T10:00:00.000Z',
    allergeni: [
      { codice: 'glutine', nome: 'Cereali contenenti glutine' },
      { codice: 'latte', nome: 'Latte' },
    ],
    piatti: [
      {
        nome: 'Pizza',
        sostituzioni: 'Impasto di riso su richiesta',
        contiene: ['glutine'],
        tracce: ['latte'],
        completo: true,
        ingredienti: [
          { nome: 'Farina', allergeni: ['glutine'], tracce: null },
          { nome: 'Pomodoro', allergeni: [], tracce: [] },
        ],
      },
      {
        nome: 'Dolce',
        sostituzioni: null,
        contiene: [],
        tracce: [],
        completo: false,
        ingredienti: [],
      },
    ],
  };
  it('cartello: piatti × allergeni, sostituzioni, versione e data, incompleti segnati', () => {
    const d = pdfAllergeniMenu(
      { azienda: 'Pizzeria' },
      { ...dati, formato: 'cartello' },
      new Date(),
    );
    expect(d.html).toContain('Cartello allergeni — Carta &lt;estiva&gt;');
    expect(d.html).toContain('Versione 2 del 11 dicembre 2026');
    expect(d.html).toContain(
      '<tr><td>Pizza</td><td class="c">X</td><td class="c">T</td><td>Impasto di riso su richiesta</td></tr>',
    );
    expect(d.html).toContain('<tr><td>Dolce *</td><td></td><td></td><td></td></tr>');
    expect(d.html).toContain('art. 19');
    expect(d.html).not.toMatch(/conform[ei]|certificat/i);
  });
  it('scheda: ingredienti con l’allergene in grassetto, tracce, sostituzioni', () => {
    const d = pdfAllergeniMenu({ azienda: 'Pizzeria' }, { ...dati, formato: 'scheda' }, new Date());
    expect(d.html).toContain('<strong>Farina</strong> (Cereali contenenti glutine), Pomodoro');
    expect(d.html).toContain('<strong>Può contenere tracce di:</strong> Latte');
    expect(d.html).toContain('<strong>Sostituzioni:</strong> Impasto di riso su richiesta');
    expect(d.html).toContain('<strong>Contiene:</strong> dati incompleti');
  });
});
