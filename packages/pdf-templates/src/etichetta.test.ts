import { describe, expect, it } from 'vitest';
import { svgCodice } from './etichetta.js';
import { pdfEtichetta, pdfFoglioEtichette } from './index.js';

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
        { nome: 'di cui acidi grassi saturi', valore: '0,2 g', diCui: true },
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
    expect(d.html).toContain('<td class="dicui">di cui acidi grassi saturi</td>');
    expect(d.html).toContain('Da consumare entro il</span> 13/12/2026');
    expect(d.html).toContain('L 20261210-1');
    expect(d.html).toContain('Calcolo automatico, da verificare');
    expect(d.html).not.toContain('Da completare');
    expect(d.html).not.toMatch(/conform[ei]|certificat/i);
  });

  it('F-308: ordine dei blocchi dell’azienda, mancanti in coda, carattere solo più grande', () => {
    const d = pdfEtichetta(
      { azienda: 'Forno' },
      { ...base, layout: { ordine: ['lotto', 'quantitaNetta', 'ignoto'], scala: 150 } },
      new Date(),
    );
    const i = (x: string) => d.html.indexOf(x);
    expect(i('L 20261210-1')).toBeLessThan(i('500 g'));
    expect(i('500 g')).toBeLessThan(i('<h1>'));
    expect(i('<h1>')).toBeLessThan(i('Ingredienti:'));
    // 8 pt del formato completo × 150%.
    expect(d.html).toContain('font-size: 12pt');
    const piccolo = pdfEtichetta(
      { azienda: 'Forno' },
      { ...base, layout: { ordine: [], scala: 50 } },
      new Date(),
    );
    expect(piccolo.html).toContain('font-size: 8pt');
  });

  it('F-335: stabilimento dopo l’operatore e marchio nell’ovale con paese, numero e sigla', () => {
    const d = pdfEtichetta(
      { azienda: 'Forno' },
      {
        ...base,
        stabilimento: 'Via dei Mulini 2, Verona',
        marchio: { paese: 'IT', numero: 'X <0>' },
      },
      new Date(),
    );
    expect(d.html).toContain('<span class="voce">Stabilimento:</span> Via dei Mulini 2, Verona');
    expect(d.html).toContain(
      '<div class="marchio"><span>IT</span><span>X &lt;0&gt;</span><span>UE</span></div>',
    );
    expect(d.html.indexOf('Forno Esempio')).toBeLessThan(d.html.indexOf('Stabilimento:'));
    expect(d.html).toContain('Marchio di identificazione (Reg. CE 853/2004');
    const senza = pdfEtichetta({ azienda: 'Forno' }, base, new Date()).html;
    expect(senza).not.toContain('class="marchio"');
    expect(senza).not.toContain('Stabilimento:');
  });

  it('F-337: importatore dopo l’operatore, paese di produzione con l’origine, note del paese', () => {
    const html = (extra: object) =>
      pdfEtichetta({ azienda: 'Forno' }, { ...base, ...extra }, new Date()).html;
    const uk = html({
      mercato: 'uk',
      lingua: 'en',
      importatore: { voce: 'Imported by:', testo: 'Esempio <Ltd>' },
    });
    expect(uk).toContain('<span class="voce">Imported by:</span> Esempio &lt;Ltd&gt;');
    expect(uk.indexOf('Forno Esempio')).toBeLessThan(uk.indexOf('Imported by:'));
    expect(uk).toContain('Irlanda del Nord');
    const ch = html({
      mercato: 'ch',
      lingua: 'de',
      produzione: { voce: 'Produktionsland:', testo: 'Italien' },
      origineIngredienti: { voce: 'Herkunft der Zutaten:', testo: 'Milch: Italien' },
    });
    expect(ch).toContain('<span class="voce">Produktionsland:</span> Italien');
    expect(ch).toContain('<span class="voce">Herkunft der Zutaten:</span> Milch: Italien');
    expect(ch).toContain('RS 817.022.16');
    const ue = html({ mercato: 'ue' });
    expect(ue).not.toContain('Irlanda del Nord');
    expect(ue).not.toContain('RS 817.022.16');
  });

  it('F-311: intestazioni della lingua, attributo lang, origine senza prefisso italiano', () => {
    const d = pdfEtichetta(
      { azienda: 'Forno' },
      {
        ...base,
        lingua: 'en',
        intestazioni: {
          ingredienti: 'Ingredients:',
          nutrizione: 'Nutrition declaration per 100 g',
        },
        origine: 'Made in Italy',
      },
      new Date(),
    );
    expect(d.html).toContain('lang="en"');
    expect(d.html).toContain('Ingredients:</span>');
    expect(d.html).toContain('Nutrition declaration per 100 g');
    expect(d.html).not.toContain('Origine:');
    expect(d.html).not.toContain('Ingredienti:');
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
    expect(retro.intestazione).toContain('Etichetta – retro');
    const lotto = pdfEtichetta(
      { azienda: 'C' },
      { ...base, formato: 'lotto_data', denominazione: null },
      new Date(),
    );
    expect(lotto.intestazione).toContain('Etichetta – solo lotto e data');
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

  it('codici GS1 in SVG (F-306): EAN-13, GS1-128, QR con l’URI, dati rifiutati', () => {
    const conCodice = (codice: Parameters<typeof svgCodice>[0]) =>
      pdfEtichetta({ azienda: 'C' }, { ...base, codice }, new Date()).html;
    const ean = conCodice({ tipo: 'ean13', valore: '9520123456788', testo: '9520123456788' });
    expect(ean).toContain('class="codice codice-ean13"><svg');
    expect(ean).toContain('provate con uno scanner');
    const gs1 = '(01)09520123456788(17)261213(10)T1';
    expect(conCodice({ tipo: 'gs1_128', valore: gs1, testo: gs1 })).toContain(
      'class="codice codice-gs1_128"><svg',
    );
    const uri = 'https://id.gs1.org/01/09520123456788/10/T1?17=261213';
    const dl = conCodice({ tipo: 'digital_link', valore: uri, testo: uri });
    expect(dl).toContain('codice-digital_link"><svg');
    expect(dl).toContain(`<p class="uri">${uri}</p>`);
    // Cifra di controllo errata: bwip-js rifiuta, il PDF lo dice senza disegnare barre.
    expect(svgCodice({ tipo: 'ean13', valore: '9520123456789', testo: '' })).toBeNull();
    expect(conCodice({ tipo: 'ean13', valore: '9520123456789', testo: '9520123456789' })).toContain(
      '<strong>Codice non generato:</strong> 9520123456789',
    );
    expect(pdfEtichetta({ azienda: 'C' }, base, new Date()).html).not.toContain('<svg');
  });

  it('F-336: misure del supporto, carattere adattato, nutrizione in riga e note', () => {
    const adattamento = {
      larghezzaMm: 58,
      altezzaMm: 40,
      margineMm: 1.5,
      pt: 6.8,
      titoloPt: 8.5,
      nutrizioneInRiga: true,
    };
    const dati = {
      ...base,
      formato: 'su_misura' as const,
      nutrizione: {
        riferimento: '100 g',
        righe: [
          { nome: 'Grassi', valore: '2 g', diCui: false },
          { nome: 'di cui acidi grassi saturi', valore: '0,2 g', diCui: true },
        ],
      },
      adattamento,
    };
    const d = pdfEtichetta({ azienda: 'Forno' }, dati, new Date());
    expect(d.html).toContain('width: 58mm');
    expect(d.html).toContain('height: 40mm');
    expect(d.html).toContain('font-size: 6.8pt');
    expect(d.html).toContain(
      'Dichiarazione nutrizionale per 100 g:</span> Grassi 2 g; di cui acidi grassi saturi 0,2 g.</p>',
    );
    expect(d.html).not.toContain('<table class="nutr">');
    expect(d.html).toContain('completa su misura, 58 × 40 mm, carattere 6,8 pt');
    expect(d.html).toContain('art. 34 par. 2');
    // Il worker controlla che nulla esca dal riquadro; gli altri formati si allungano.
    expect(d.nonTagliare).toBe('.etichetta');
    expect(pdfEtichetta({ azienda: 'Forno' }, base, new Date()).nonTagliare).toBeUndefined();
    const solo = pdfEtichetta(
      { azienda: 'Forno' },
      { ...base, formato: 'lotto_data', denominazione: null },
      new Date(),
    );
    expect(solo.html).toContain('Riporta solo la data e il lotto');
  });

  it('F-307: copie sul foglio nella misura del formato, senza intestazione', () => {
    const d = pdfFoglioEtichette(
      { azienda: 'Forno' },
      base,
      {
        paginaLarghezzaMm: 210,
        paginaAltezzaMm: 297,
        etichettaLarghezzaMm: 105,
        etichettaAltezzaMm: 148.5,
        pagine: [
          [
            { xMm: 105, yMm: 0 },
            { xMm: 0, yMm: 148.5 },
          ],
          [{ xMm: 0, yMm: 0 }],
        ],
      },
      new Date(),
    );
    expect(d.senzaIntestazione).toBe(true);
    expect(d.html).toContain('@page { size: 210mm 297mm; margin: 0; }');
    expect(d.html.match(/<section class="pagina">/g)).toHaveLength(2);
    expect(d.html.match(/class="posto"/g)).toHaveLength(3);
    expect(d.html).toContain('style="left:105mm;top:0mm"');
    // Stessa etichetta in ogni posto, con il corpo del carattere del formato completo.
    expect(d.html.match(/<h1>[^<]*<\/h1>/g)).toHaveLength(3);
    expect(d.html).toContain('font-size: 8pt');
    // Le note di controllo stanno nel PDF della singola etichetta, non sul foglio adesivo.
    expect(d.html).not.toContain('Calcolo automatico, da verificare');
    expect(pdfEtichetta({ azienda: 'Forno' }, base, new Date()).senzaIntestazione).toBeUndefined();
  });
});
