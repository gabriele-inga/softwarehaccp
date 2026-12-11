import { describe, expect, it } from 'vitest';
import { pdfOrganigramma } from './index.js';

describe('pdf dell’organigramma (F-227)', () => {
  it('responsabili, sedi e mansioni, testi escapati', () => {
    const d = pdfOrganigramma(
      { azienda: 'Trattoria' },
      {
        data: '2026-12-11',
        responsabileAziendale: {
          nome: 'Anna <Rossi>',
          mansione: 'Titolare',
          ruolo: 'Amministratore',
          dal: '2026-01-15',
        },
        sedi: [
          {
            nome: 'Cucina',
            responsabile: null,
            gruppi: [
              {
                mansione: 'Cuoco',
                addetti: [
                  { nome: 'Marco Bianchi', mansione: 'Cuoco', ruolo: 'Dipendente' },
                  { nome: 'Luca Verdi', mansione: 'Cuoco', ruolo: null },
                ],
              },
            ],
          },
        ],
        senzaSede: [],
      },
      new Date(),
    );
    expect(d.html).toContain('Anna &lt;Rossi&gt;');
    expect(d.html).toContain('in carica dal 15/01/2026');
    expect(d.html).toContain('Responsabile HACCP della sede:</strong> non nominato');
    expect(d.html).toContain('<td>Cuoco</td><td>Marco Bianchi</td><td>Dipendente</td>');
    expect(d.html).toContain('<td></td><td>Luca Verdi</td><td>—</td>');
    expect(d.html).not.toContain('senza sede');
    expect(d.html).not.toMatch(/conform[ei]|certificat/i);
  });
  it('sede senza addetti e addetti senza sede', () => {
    const d = pdfOrganigramma(
      { azienda: 'X' },
      {
        data: '2026-12-11',
        responsabileAziendale: null,
        sedi: [{ nome: 'Bar', responsabile: null, gruppi: [] }],
        senzaSede: [
          { mansione: null, addetti: [{ nome: 'Eva Neri', mansione: null, ruolo: null }] },
        ],
      },
      new Date(),
    );
    expect(d.html).toContain('Nessun addetto attivo.');
    expect(d.html).toContain('Mansione non indicata');
    expect(d.html).toContain('Responsabile HACCP aziendale:</strong> non nominato');
  });
});
