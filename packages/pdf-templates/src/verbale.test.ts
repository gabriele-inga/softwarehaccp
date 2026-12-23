import { describe, expect, it } from 'vitest';
import { DISCLAIMER_EXPORT } from './disclaimer.js';
import { pdfVerbaleVisita } from './verbale.js';

describe('pdfVerbaleVisita', () => {
  it('rilievi con NC, azioni fatte e da fare, avvertenza, testo escapato, nessuna conformità', () => {
    const { html, piede } = pdfVerbaleVisita(
      { azienda: 'Trattoria', sede: 'Cucina' },
      {
        sede: 'Cucina',
        dataVisita: '2026-12-20',
        stato: 'chiuso',
        redattoDa: 'Carla',
        chiusoIl: '2026-12-20T10:00:00.000Z',
        chiusoDa: 'Carla',
        presenti: 'Titolare\nCuoco',
        puntiVerificati: 'Celle',
        note: null,
        rilievi: [{ numero: 1, testo: 'Guarnizione <rovinata>', nc: 'NC-2026-001' }],
        azioni: [
          {
            descrizione: 'Cambiare la guarnizione',
            responsabile: 'Titolare',
            scadenza: '2027-01-10',
            rilievo: 1,
            fattaIl: null,
          },
          {
            descrizione: 'Rifare le etichette',
            responsabile: 'Cuoco',
            scadenza: '2027-01-05',
            rilievo: null,
            fattaIl: '2027-01-04',
          },
        ],
      },
      new Date('2026-12-21T09:00:00Z'),
    );
    expect(html).toContain('Verbale di visita del 20/12/2026');
    expect(html).toContain('Guarnizione &lt;rovinata&gt;');
    expect(html).toContain('NC-2026-001');
    expect(html).toContain('Titolare<br>Cuoco');
    expect(html).toContain('da fare');
    expect(html).toContain('fatta il 04/01/2027');
    expect(piede).toContain(DISCLAIMER_EXPORT);
    expect(html).not.toMatch(/conform|certificat|a norma|garantisc/i);
  });
});
