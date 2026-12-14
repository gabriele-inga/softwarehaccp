/** F-226: planimetrie dei locali nei PDF (pacchetto ispezione e manuale compilato). */
import { describe, expect, it } from 'vitest';
import { pdfModulo, pdfPlanimetrie, svgPlanimetria, type PlanimetriaPdf } from './index.js';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const pianta: PlanimetriaPdf = {
  locale: 'Cucina <1>',
  immagine: PNG,
  proporzione: 0.5,
  marcatori: [
    { tipo: 'attrezzatura', etichetta: 'Forno & griglia', x: 0.25, y: 0.5, inattivo: false },
    { tipo: 'nota', etichetta: 'Lavello', x: 1, y: 0, inattivo: true },
  ],
  flussi: [
    {
      tipo: 'rifiuti',
      colore: '#92400e',
      etichetta: 'Verso il deposito',
      punti: [
        { x: 0, y: 0 },
        { x: 0.5, y: 1 },
      ],
    },
  ],
  note: 'Riga 1\nRiga 2',
};

describe('planimetrie in PDF', () => {
  it('SVG con immagine, frecce con la punta e marcatori numerati nelle coordinate del disegno', () => {
    const svg = svgPlanimetria(pianta);
    expect(svg).toContain('viewBox="0 0 1000 500"');
    expect(svg).toContain(`<image href="${PNG}"`);
    expect(svg).toContain('points="0.0,0.0 500.0,500.0"');
    expect(svg).toContain('marker-end="url(#punta-92400e)"');
    expect(svg).toContain('cx="250.0" cy="250.0"');
    expect(svg).toContain('stroke-dasharray="4 3"');
  });

  it('immagine o colore non validi: foglio bianco e colore neutro (niente HTML iniettato)', () => {
    const svg = svgPlanimetria({
      ...pianta,
      immagine: 'javascript:alert(1)',
      flussi: pianta.flussi.map((f) => ({ ...f, colore: 'red"/><script>' })),
    });
    expect(svg).not.toContain('javascript:');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('<rect');
    expect(svg).toContain('stroke="#374151"');
  });

  it('PDF delle planimetrie con legenda, testi con escape e note', () => {
    const d = pdfPlanimetrie(
      { azienda: 'Trattoria' },
      [pianta, { ...pianta, locale: 'Sala' }],
      new Date(),
    );
    expect(d.html).toContain('<h1>Planimetrie dei locali</h1>');
    expect(d.html).toContain('Cucina &lt;1&gt;');
    expect(d.html).toContain('Forno &amp; griglia');
    expect(d.html).toContain('(non più attivo)');
    expect(d.html).toContain('Rifiuti');
    expect(d.html).toContain('Riga 1<br>Riga 2');
    // Una planimetria per pagina dalla seconda in poi.
    expect(d.html.match(/break-before:page/g)).toHaveLength(1);
  });

  it('il modulo compilato (manuale) le porta in appendice solo se ci sono', () => {
    const dati = { titolo: 'Manuale HACCP', descrizione: null, sezioni: [], valori: {} };
    const senza = pdfModulo({ azienda: 'Trattoria' }, dati, new Date());
    expect(senza.html).not.toContain('Planimetrie dei locali');
    const con = pdfModulo({ azienda: 'Trattoria' }, { ...dati, planimetrie: [pianta] }, new Date());
    expect(con.html).toContain('Planimetrie dei locali');
    expect(con.html).toContain('<h3>Cucina &lt;1&gt;</h3>');
  });
});
