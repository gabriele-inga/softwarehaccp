import { describe, expect, it } from 'vitest';
import { pdfContaminazione } from './index.js';

describe('pdf della matrice della contaminazione crociata (F-321)', () => {
  it('righe con misure, pulizia collegata, testi escapati', () => {
    const d = pdfContaminazione(
      { azienda: 'Trattoria', sede: 'Cucina centrale' },
      {
        righe: [
          {
            sorgente: 'Farina <00>',
            destinazione: 'Piatti senza glutine',
            tipo: 'Allergene → altro',
            allergeni: ['Cereali contenenti glutine'],
            pericolo: 'Allergene',
            misure: ['separazione temporale', 'pulizia e controllo dei residui'],
            descrizioneMisure: 'Prima i piatti senza glutine',
            responsabile: 'Capo cuoco',
            pulizia: 'Tagliere',
            prodotto: 'Sanificante, 20 ml per litro',
          },
        ],
      },
      new Date(),
    );
    expect(d.html).toContain('Farina &lt;00&gt;');
    expect(d.html).toContain('Piano pulizie: Tagliere');
    expect(d.html).toContain('Prodotto: Sanificante, 20 ml per litro');
    expect(d.html).toContain('<td>Capo cuoco</td>');
    expect(d.html).not.toMatch(/conform[ei]|certificat/i);
  });
  it('senza righe', () => {
    const d = pdfContaminazione({ azienda: 'X' }, { righe: [] }, new Date());
    expect(d.html).toContain('Nessuna coppia registrata.');
  });
});
