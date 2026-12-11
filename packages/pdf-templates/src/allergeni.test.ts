import { describe, expect, it } from 'vitest';
import { pdfMatriceAllergeni } from './index.js';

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
