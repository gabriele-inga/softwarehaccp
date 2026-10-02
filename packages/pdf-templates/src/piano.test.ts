/** PDF del piano (F-078): filigrana, dati dell'approvazione, markdown sicuro, impronta stabile. */
import { describe, expect, it } from 'vitest';
import { markdownHtml, pdfPiano, type DatiPiano } from './index.js';

const snapshot: DatiPiano['snapshot'] = {
  titolo: 'Piano HACCP',
  numero: 2,
  sezioni: [
    {
      chiave: 'scopo',
      titolo: 'Scopo',
      contenuto: '# Titolo\nTesto **importante** <script>x</script>\n\n- uno\n- due',
      riferimenti: ['Reg. (CE) 852/2004'],
    },
    { chiave: 'vuota', titolo: 'Vuota', contenuto: '', riferimenti: [] },
  ],
  fasi: [{ codice: 'F1', nome: 'Ricevimento', descrizione: null, precedenti: [] }],
  pericoli: [
    {
      fase: 'Ricevimento',
      categoria: 'biologico',
      descrizione: 'Contaminazione',
      valutazione: { gravita: 3, probabilita: 2 },
      significativo: true,
      misureControllo: 'Controllo temperatura',
    },
  ],
  puntiCritici: [
    {
      codice: 'CCP1',
      tipo: 'ccp',
      fase: 'Ricevimento',
      pericolo: 'Contaminazione',
      limitiCritici: 'Definiti dal consulente',
      monitoraggio: null,
      azioniCorrettive: null,
      verifiche: null,
      responsabile: 'Giulia',
    },
  ],
};
const dati = (o: Partial<DatiPiano>): DatiPiano => ({
  stato: 'approvata',
  snapshot,
  approvazione: {
    da: 'Marco Bianchi',
    il: '2026-10-01T08:00:00.000Z',
    hashSnapshot: 'f'.repeat(64),
  },
  diagramma: null,
  storico: [
    {
      numero: 2,
      stato: 'approvata',
      approvataIl: '2026-10-01T08:00:00.000Z',
      approvataDa: 'Marco Bianchi',
      note: 'Prima revisione',
    },
  ],
  ...o,
});

describe('pdf del piano', () => {
  it('approvata: dati della firma e hash, nessuna filigrana', () => {
    const d = pdfPiano({ azienda: 'Trattoria' }, dati({}), new Date());
    expect(d.html).toContain('Approvata da Marco Bianchi il 01/10/26, 10:00');
    expect(d.html).toContain('f'.repeat(64));
    expect(d.html).not.toContain('>BOZZA<');
    expect(d.html).toContain('CCP CCP1 · Ricevimento');
    expect(d.html).toContain('gravita: 3');
    expect(d.html).toContain('<li>Reg. (CE) 852/2004</li>');
    expect(d.html).toContain('Storico delle revisioni');
    expect(d.html).toContain('Sezione da completare.');
    expect(d.html.toLowerCase()).not.toMatch(/firma digitale|qualificat|certificat/);
  });

  it('bozza: filigrana e nessuna approvazione', () => {
    const d = pdfPiano({ azienda: 'T' }, dati({ stato: 'bozza', approvazione: null }), new Date());
    expect(d.html).toContain('>BOZZA<');
    expect(d.html).toContain('non approvata, non in vigore');
  });

  it('impronta riproducibile: non dipende da storico, data di generazione o diagramma', () => {
    const a = pdfPiano({ azienda: 'T' }, dati({}), new Date('2026-10-01'));
    const b = pdfPiano(
      { azienda: 'T' },
      dati({
        storico: [
          ...dati({}).storico,
          { numero: 3, stato: 'bozza', approvataIl: null, approvataDa: null, note: null },
        ],
      }),
      new Date('2026-12-01'),
    );
    expect(a.impronta).toBe(b.impronta);
    const c = pdfPiano(
      { azienda: 'T' },
      dati({
        approvazione: { da: 'X', il: '2026-10-01T08:00:00.000Z', hashSnapshot: 'e'.repeat(64) },
      }),
      new Date(),
    );
    expect(c.impronta).not.toBe(a.impronta);
  });

  it('markdown: testo mai interpretato come HTML', () => {
    const h = markdownHtml('# Titolo\nRiga **forte** <img src=x onerror=alert(1)>\n1. a\n2. b');
    expect(h).toContain('<p><strong>Titolo</strong></p>');
    expect(h).toContain('<strong>forte</strong>');
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(h).toContain('<ol><li>a</li><li>b</li></ol>');
  });
});
