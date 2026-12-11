import { describe, expect, it } from 'vitest';
import { pdfSchedeProdotto } from './index.js';

const vuoti = {
  origineMaterie: null,
  caratteristiche: null,
  trasformazione: 'Cottura <forno>',
  confezionamento: null,
  distribuzione: null,
  criteri: null,
  usoPrevisto: 'Consumo tal quale',
  consumatori: null,
};

describe('pdf delle schede prodotto (F-322)', () => {
  it('campi compilati, vuoti da compilare, durata dall’etichetta, allergeni', () => {
    const d = pdfSchedeProdotto(
      { azienda: 'Forno' },
      {
        prodotti: [
          {
            nome: 'Pane',
            campi: vuoti,
            ingredienti: ['Farina (in Impasto)'],
            contiene: ['Cereali contenenti glutine'],
            tracce: ['Soia'],
            completo: true,
            etichetta: {
              tipoData: 'scadenza',
              giorniDurata: 3,
              conservazione: 'In luogo fresco',
              istruzioniUso: null,
            },
            aggiornatoIl: '2026-12-11T10:00:00.000Z',
          },
        ],
      },
      new Date(),
    );
    expect(d.html).toContain('Scheda prodotto — Pane');
    expect(d.html).toContain('<td>Cottura &lt;forno&gt;</td>');
    expect(d.html).toContain('<td>3 giorni (da consumarsi entro)</td>');
    expect(d.html).toContain('<td>In luogo fresco</td>');
    expect(d.html).toContain('Cereali contenenti glutine · può contenere tracce di Soia');
    expect(d.html).toContain('<em>da compilare</em>');
    expect(d.html).toContain('Scheda aggiornata il 11 dicembre 2026.');
    expect(d.html).not.toMatch(/conform[ei]|certificat/i);
  });
  it('più prodotti e nessun prodotto', () => {
    expect(pdfSchedeProdotto({ azienda: 'X' }, { prodotti: [] }, new Date()).html).toContain(
      'Nessun prodotto.',
    );
  });
});
