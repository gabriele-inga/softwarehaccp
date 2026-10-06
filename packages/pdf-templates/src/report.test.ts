import { describe, expect, it } from 'vitest';
import { pdfConfrontoSedi } from './index.js';

const v = (attesi: number, inFinestra: number, indice: number | null) => ({
  attesi,
  inFinestra,
  indice,
  fuoriLimite: 2,
  ncAperte: 1,
  ncChiuse: 0,
});

describe('pdf del confronto tra sedi', () => {
  it('una riga per sede con i due periodi e i totali', () => {
    const d = pdfConfrontoSedi(
      { azienda: 'Trattoria' },
      {
        dal: '2026-10-01',
        al: '2026-10-31',
        confrontoDal: '2026-08-31',
        confrontoAl: '2026-09-30',
        sedi: [{ nome: 'Via <Roma>', periodo: v(10, 9, 90), confronto: v(0, 0, null) }],
        totale: { periodo: v(10, 9, 90), confronto: v(0, 0, null) },
      },
      new Date(),
    );
    expect(d.html).toContain('Confronto tra sedi: 01/10/2026 – 31/10/2026');
    expect(d.html).toContain('<td>Via &lt;Roma&gt;</td><td>90% (9/10)</td><td>—</td>');
    expect(d.html).toContain('<th>Totale</th>');
    expect(d.html).toContain('size: A4 landscape');
  });
});
