/** Modelli dei PDF (F-076): impronta stabile, escape, piè di pagina con avvertenza. */
import { describe, expect, it } from 'vitest';
import { DISCLAIMER_EXPORT, documentoPdf, escapa, improntaDati, pdfDiProva } from './index.js';

describe('modelli PDF', () => {
  it('impronta indipendente dall’ordine delle chiavi', () => {
    expect(improntaDati({ a: 1, b: [1, { y: 2, x: 1 }] })).toBe(
      improntaDati({ b: [1, { x: 1, y: 2 }], a: 1 }),
    );
    expect(improntaDati({ a: 1 })).not.toBe(improntaDati({ a: 2 }));
    expect(improntaDati({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });

  it('dati escapati, logo solo come data URL di immagine, piede completo', () => {
    const d = documentoPdf({
      intestazione: {
        azienda: 'Bar <script>',
        sede: 'Via "Roma"',
        titolo: 'Registro',
        logo: 'javascript:alert(1)',
      },
      corpo: `<p>${escapa('<b>x</b>')}</p>`,
      dati: { x: 1 },
      generatoIl: new Date('2026-10-02T08:30:00Z'),
    });
    expect(d.intestazione).toContain('Bar &lt;script&gt;');
    expect(d.intestazione).not.toContain('javascript:');
    expect(d.html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(d.piede).toContain('02/10/26, 10:30');
    expect(d.piede).toContain(d.impronta);
    expect(d.piede).toContain('class="pageNumber"');
    expect(d.piede).toContain(escapa(DISCLAIMER_EXPORT));
    expect(`${d.html}${d.piede}${d.intestazione}`.toLowerCase()).not.toMatch(/certificat|garantit/);
  });

  it('F-171: riga dei riferimenti (REA, SCIA) nell’intestazione, escapata; assente se vuota', () => {
    const base = { corpo: '', dati: {}, generatoIl: new Date() };
    const con = documentoPdf({
      ...base,
      intestazione: { azienda: 'Bar', titolo: 'Registro', riferimenti: 'REA RM-1 · SCIA <n. 1>' },
    });
    expect(con.intestazione).toContain('REA RM-1 · SCIA &lt;n. 1&gt;');
    const senza = documentoPdf({ ...base, intestazione: { azienda: 'Bar', titolo: 'Registro' } });
    expect(senza.intestazione).not.toContain('font-size:7pt');
  });

  it('documento di prova', () => {
    const d = pdfDiProva({ azienda: 'Trattoria' }, new Date());
    expect(d.html).toContain('Riga di prova 60');
  });
});
