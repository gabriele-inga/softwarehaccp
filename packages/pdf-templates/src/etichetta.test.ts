import { describe, expect, it } from 'vitest';
import { pdfEtichetta } from './index.js';

describe('pdf dell’etichetta di prodotto (F-304)', () => {
  const base = {
    denominazione: 'Pane <comune>',
    ingredienti: [
      { testo: 'Farina di ', evidenza: false },
      { testo: 'grano', evidenza: true },
      { testo: ', acqua', evidenza: false },
    ],
    tracce: 'Può contenere: sesamo.',
    quantitaNetta: '500 g',
    data: { dicitura: 'Da consumare entro il', valore: '13/12/2026' },
    lotto: 'L 20261210-1',
    conservazione: 'Conservare in frigorifero.',
    istruzioniUso: null,
    operatore: 'Forno Esempio, via Roma 1',
    origine: null,
    nutrizione: {
      riferimento: '100 g',
      righe: [
        { nome: 'Energia', valore: '1000 kJ / 239 kcal', diCui: false },
        { nome: 'Acidi grassi saturi', valore: '0,2 g', diCui: true },
      ],
    },
    mancanze: [],
  };

  it('evidenzia gli allergeni, escapa i testi e riporta l’avvertenza', () => {
    const d = pdfEtichetta({ azienda: 'Forno' }, base, new Date());
    expect(d.html).toContain('<h1>Pane &lt;comune&gt;</h1>');
    expect(d.html).toContain(
      '<span class="voce">Ingredienti:</span> Farina di <strong>grano</strong>, acqua.',
    );
    expect(d.html).toContain('<td class="dicui">di cui Acidi grassi saturi</td>');
    expect(d.html).toContain('Da consumare entro il</span> 13/12/2026');
    expect(d.html).toContain('L 20261210-1');
    expect(d.html).toContain('Calcolo automatico, da verificare');
    expect(d.html).not.toContain('Da completare');
    expect(d.html).not.toMatch(/conform[ei]|certificat/i);
  });

  it('senza tabella nutrizionale ed elenca le mancanze fuori dall’etichetta', () => {
    const d = pdfEtichetta(
      { azienda: 'Forno' },
      { ...base, nutrizione: null, mancanze: ['lotto <x>'] },
      new Date(),
    );
    expect(d.html).not.toContain('Dichiarazione nutrizionale');
    expect(d.html).toContain('Da completare prima dell’uso:</strong> lotto &lt;x&gt;.');
  });
});

describe('formati dell’etichetta (F-305)', () => {
  const base = {
    denominazione: 'Mozzarella',
    ingredienti: [{ testo: 'Latte', evidenza: true }],
    tracce: null,
    quantitaNetta: '437 g',
    data: null,
    lotto: null,
    conservazione: null,
    istruzioniUso: null,
    operatore: null,
    origine: null,
    nutrizione: null,
    mancanze: [],
  };

  it('misure e caratteri del formato, nota di controllo', () => {
    const piccola = pdfEtichetta({ azienda: 'C' }, { ...base, formato: 'piccola' }, new Date());
    expect(piccola.html).toContain('width: 70mm; min-height: 40mm');
    expect(piccola.html).toContain('font-size: 6.5pt');
    expect(piccola.html).toContain('sotto 80 cm²');
    const retro = pdfEtichetta(
      { azienda: 'C' },
      { ...base, formato: 'retro', denominazione: null },
      new Date(),
    );
    expect(retro.html).not.toContain('<h1>');
    expect(retro.html).toContain('nello stesso campo visivo');
  });

  it('minima con «Contiene» e peso variabile con i prezzi', () => {
    const minima = pdfEtichetta(
      { azienda: 'C' },
      { ...base, formato: 'minima', ingredienti: [], contiene: 'Contiene: latte.' },
      new Date(),
    );
    expect(minima.html).toContain('<p><strong>Contiene: latte.</strong></p>');
    expect(minima.html).not.toContain('Ingredienti:');
    const pv = pdfEtichetta(
      { azienda: 'C' },
      {
        ...base,
        formato: 'peso_variabile',
        prezzo: { perKg: '€ 12,35/kg', totale: '€ 5,40' },
      },
      new Date(),
    );
    expect(pv.html).toContain(
      '<span class="voce">Prezzo al kg:</span> € 12,35/kg · <span class="voce">Prezzo:</span> € 5,40',
    );
  });
});
