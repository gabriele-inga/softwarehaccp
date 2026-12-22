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
    // F-403 (B-21): senza matrice, nomi leggibili e non le chiavi interne.
    expect(d.html).toContain('Gravità: 3<br>Probabilità: 2');
    expect(d.html).not.toContain('gravita: 3');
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

  it('F-233: riepilogo della cultura dopo la sua sezione, senza giudizi né effetti sull’impronta', () => {
    const conSezione: DatiPiano['snapshot'] = {
      ...snapshot,
      sezioni: [
        ...snapshot.sezioni,
        {
          chiave: 'cultura_sicurezza',
          titolo: 'Cultura della sicurezza alimentare',
          contenuto: '## Comunicazione (XI bis, 1 d)',
          riferimenti: [],
        },
      ],
    };
    const cultura = {
      alIl: '2026-12-12',
      punti: [
        {
          chiave: 'comunicazione',
          titolo: 'Comunicazione',
          riferimento: 'XI bis, 1 d',
          evidenze: 2,
          ultimaEvidenzaIl: '2026-12-01',
          indicatori: [{ chiave: 'segnalazioni', valore: 3 }],
        },
        {
          chiave: 'risorse',
          titolo: 'Risorse <b>',
          riferimento: 'XI bis, 1 e',
          evidenze: 0,
          ultimaEvidenzaIl: null,
          indicatori: [{ chiave: 'ultimoRiesameIl', valore: '2026-11-30' }],
        },
      ],
    };
    const senza = pdfPiano({ azienda: 'T' }, dati({ snapshot: conSezione }), new Date());
    const con = pdfPiano({ azienda: 'T' }, dati({ snapshot: conSezione, cultura }), new Date());
    expect(senza.html).not.toContain('Evidenze registrate nel programma');
    expect(con.html).toContain('Evidenze registrate nel programma al 12/12/2026');
    expect(con.html).toContain('evidenze registrate: 2 (ultima il 01/12/2026)');
    expect(con.html).toContain('nessuna evidenza registrata');
    expect(con.html).toContain('Segnalazioni del personale: 3');
    expect(con.html).toContain('Ultimo riesame firmato: 30/11/2026');
    expect(con.html).toContain('Risorse &lt;b&gt;');
    expect(con.html.indexOf('Evidenze registrate nel programma')).toBeGreaterThan(
      con.html.indexOf('Cultura della sicurezza alimentare'),
    );
    expect(con.html).not.toMatch(/conforme|certificat|a norma|adeguat/i);
    expect(con.impronta).toBe(senza.impronta);
    // Senza la sezione nel piano il riepilogo non compare.
    expect(pdfPiano({ azienda: 'T' }, dati({ cultura }), new Date()).html).not.toContain(
      'Evidenze registrate nel programma',
    );
  });

  it('markdown: testo mai interpretato come HTML', () => {
    const h = markdownHtml('# Titolo\nRiga **forte** <img src=x onerror=alert(1)>\n1. a\n2. b');
    expect(h).toContain('<p><strong>Titolo</strong></p>');
    expect(h).toContain('<strong>forte</strong>');
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(h).toContain('<ol><li>a</li><li>b</li></ol>');
  });

  it('F-096: diagramma delle fasi in SVG con CCP evidenziato, anche accanto all’immagine caricata', () => {
    const diagrammaFasi = {
      larghezza: 300,
      altezza: 300,
      nodo: { larghezza: 200, altezza: 64 },
      nodi: [
        { x: 24, y: 24, etichetta: 'Ricevimento <merci>', tipo: 'CCP' },
        { x: 24, y: 144, etichetta: 'Stoccaggio', tipo: null },
      ],
      archi: [{ x1: 124, y1: 88, x2: 124, y2: 144 }],
    };
    const html = pdfPiano({ azienda: 'T' }, dati({ diagrammaFasi }), new Date()).html;
    expect(html).toContain('<svg');
    expect(html).toContain('Ricevimento &lt;merci&gt;');
    expect(html).toContain('stroke="#991b1b" stroke-width="3"');
    expect(html).toContain('marker-end="url(#punta)"');
    const conImmagine = pdfPiano(
      { azienda: 'T' },
      dati({ diagrammaFasi, diagramma: 'data:image/png;base64,AAAA' }),
      new Date(),
    ).html;
    expect(conImmagine).toContain('<svg');
    expect(conImmagine).toContain('<img src="data:image/png;base64,AAAA"');
  });

  it('F-330: descrizione dei prodotti prima del diagramma; voci mancanti «da completare»', () => {
    const pane = {
      nome: 'Pane <b>',
      campi: {
        origineMaterie: null,
        caratteristiche: null,
        trasformazione: 'Cottura',
        confezionamento: null,
        distribuzione: null,
        criteri: null,
        usoPrevisto: 'Consumo tal quale',
        consumatori: null,
      },
      ingredienti: ['Farina (in Impasto)'],
      contiene: ['Cereali contenenti glutine'],
      tracce: [],
      completo: true,
      etichetta: {
        tipoData: 'scadenza' as const,
        giorniDurata: 3,
        conservazione: null,
        istruzioniUso: null,
      },
      aggiornatoIl: '2026-12-01T10:00:00.000Z',
    };
    const approvata = pdfPiano(
      { azienda: 'T' },
      dati({ snapshot: { ...snapshot, prodotti: [pane] } }),
      new Date(),
    ).html;
    expect(approvata).toContain('<h2>Descrizione dei prodotti</h2>');
    expect(approvata).toContain('come erano all’approvazione');
    expect(approvata).toContain('<h4>Pane &lt;b&gt;</h4>');
    expect(approvata).toContain('Consumo tal quale');
    expect(approvata).toContain('3 giorni (da consumarsi entro)');
    expect(approvata).toContain('class="mancante"');
    expect(approvata.indexOf('Descrizione dei prodotti')).toBeLessThan(
      approvata.indexOf('Fasi del processo'),
    );
    const vuota = pdfPiano(
      { azienda: 'T' },
      dati({ stato: 'bozza', approvazione: null, snapshot: { ...snapshot, prodotti: [] } }),
      new Date(),
    ).html;
    expect(vuota).toContain('alla data di stampa');
    expect(vuota).toContain('Nessun prodotto finito registrato');
    // Versione congelata prima di F-330: nessuna sezione.
    expect(pdfPiano({ azienda: 'T' }, dati({}), new Date()).html).not.toContain(
      'Descrizione dei prodotti',
    );
  });

  it('F-403: valutazione con le etichette della matrice e il valore', () => {
    const matrice = {
      assi: [
        {
          chiave: 'gravita',
          etichetta: 'Gravità',
          livelli: [
            { valore: 2, etichetta: 'Media' },
            { valore: 3, etichetta: 'Alta' },
          ],
        },
        {
          chiave: 'probabilita',
          etichetta: 'Probabilità',
          livelli: [
            { valore: 1, etichetta: 'Bassa' },
            { valore: 2, etichetta: 'Media' },
          ],
        },
      ],
      operazione: 'prodotto' as const,
      // ESEMPIO – valore dimostrativo
      soglie: [
        { da: 1, etichetta: 'Basso (esempio)' },
        { da: 6, etichetta: 'Alto (esempio)' },
      ],
    };
    const d = pdfPiano({ azienda: 'T' }, dati({ matrice }), new Date());
    expect(d.html).toContain(
      'Gravità: Alta<br>Probabilità: Media<br><strong>Valore 6 · Alto (esempio)</strong>',
    );
    expect(d.html).toContain('matrice del rischio in uso alla data di stampa');
  });
});
