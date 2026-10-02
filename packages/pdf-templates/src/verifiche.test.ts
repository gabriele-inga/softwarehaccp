/** PDF di un audit interno (F-098): esiti per voce con sezioni, NC, riepilogo, escape. */
import { describe, expect, it } from 'vitest';
import { pdfVerificaInterna } from './index.js';

describe('pdf audit interno', () => {
  it('voci per sezione con esito, note e NC; riepilogo dei conteggi', () => {
    const d = pdfVerificaInterna(
      { azienda: 'Trattoria' },
      {
        titolo: 'Igiene <cucina>',
        pianificataIl: '2026-10-02',
        eseguitaIl: '2026-10-02T08:00:00.000Z',
        stato: 'completato',
        auditore: 'Anna Rossi',
        completataDa: 'Anna Rossi',
        note: null,
        voci: [
          { sezione: 'Locali', testo: 'Pavimenti puliti', esito: 'conforme', note: null, nc: null },
          {
            sezione: 'Locali',
            testo: 'Zanzariere integre',
            esito: 'non conforme',
            note: 'Rete strappata',
            nc: 'NC-2026-0001',
          },
          { sezione: null, testo: 'Registri compilati', esito: null, note: null, nc: null },
        ],
      },
      new Date('2026-10-02T09:00:00Z'),
    );
    expect(d.html).toContain('Audit interno: Igiene &lt;cucina&gt;');
    expect(d.html).toContain('<tr><th colspan="4">Locali</th></tr>');
    expect(d.html).toContain('Rete strappata');
    expect(d.html).toContain('NC-2026-0001');
    expect(d.html).toContain(
      'Conformi: 1 · Non conformi: 1 · Non applicabili: 0 · Da compilare: 1',
    );
    expect(d.html.toLowerCase()).not.toMatch(/certificat|conformità garantita/);
  });
});
