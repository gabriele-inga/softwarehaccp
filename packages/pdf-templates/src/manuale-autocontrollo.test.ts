import { describe, expect, it } from 'vitest';
import {
  DISCLAIMER_EXPORT,
  escapa,
  pdfManualeAutocontrollo,
  type DatiManualeAutocontrolloPdf,
  type DatiManualePdf,
} from './index.js';
import { suap } from './manuale-autocontrollo.js';

const dati: DatiManualePdf = {
  impresa: {
    ragioneSociale: 'Trattoria <Esempio>',
    piva: '01234567890',
    codiceFiscale: null,
    sedeLegale: null,
    numeroRea: 'MI-123',
    cameraCommercio: 'Milano',
    pec: null,
    titolare: 'Marco Bianchi, titolare',
    sede: { nome: 'Centro', indirizzo: 'Via Roma 1', numeroRegistrazione: null, telefono: null },
    scia: {
      numeroProtocollo: 'P-77',
      dataPresentazione: '2024-03-15',
      comuneSuap: 'Milano',
      attivitaDichiarate: null,
      riconoscimentoNumero: null,
    },
  },
  locali: ['Cucina', 'Sala'],
  attrezzature: [{ nome: 'Frigo 1', tipo: 'frigorifero', locale: 'Cucina' }],
  organigramma: {
    responsabili: [{ nome: 'Giulia Verdi', aziendale: false, dal: '2026-01-01' }],
    addetti: [{ nome: 'Ahmed Karim', mansione: 'Cuoco' }],
  },
  piano: {
    titolo: 'Piano della Trattoria',
    numero: 2,
    approvataIl: '2026-11-01',
    aziendale: false,
    fasi: [{ codice: 'F1', nome: 'Ricevimento', descrizione: null }],
    pericoli: [
      {
        fase: 'Ricevimento',
        categoria: 'biologico',
        descrizione: 'Crescita microbica',
        significativo: true,
        misureControllo: null,
      },
    ],
    puntiCritici: [],
  },
  pulizie: [],
  strumenti: [],
  fornitori: [{ ragioneSociale: 'Ortofrutta', categorie: ['verdura'] }],
  analisi: [],
  formazione: { addetti: 1, attestati: 1, scaduti: 0, addettiSenzaAttestato: 0 },
  procedure: [{ titolo: 'Frigoriferi', aziendale: false, versione: 1, approvataIl: '2026-12-01' }],
  registri: { modelli: [{ nome: 'Temperature', tipo: 'temperatura' }], punti: [] },
  riesame: null,
  prodotti: [],
};

const manuale: DatiManualeAutocontrolloPdf = {
  titolo: 'Manuale di autocontrollo',
  tipologia: 'Ristorante',
  parti: [
    { chiave: 'inquadramento', titolo: 'Inquadramento dell’impresa' },
    { chiave: 'sistema', titolo: 'Documentazione e verifica' },
  ],
  capitoli: [
    {
      chiave: 'dati_impresa',
      parte: 'inquadramento',
      titolo: 'Dati dell’impresa',
      dati: 'impresa',
      testo: 'Contatti: **telefono** <script>alert(1)</script>',
      daCompletare: ['Sede legale'],
      procedure: [],
    },
    {
      chiave: 'pulizia',
      parte: 'sistema',
      titolo: 'Pulizia e sanificazione',
      dati: 'pulizie',
      testo: '- cosa viene pulito\n- metodo',
      daCompletare: [],
      procedure: [{ titolo: 'Pulizia e sanificazione', stato: 'da_adottare' }],
    },
  ],
  dati,
  fonte: 'Linee guida (Word), §21',
  versioneModello: '2026-12-12',
};

describe('pdf del manuale di autocontrollo (F-210)', () => {
  it('capitolo dei prodotti: una scheda per prodotto, campi vuoti da completare', () => {
    const d = pdfManualeAutocontrollo(
      { azienda: 'T' },
      {
        ...manuale,
        capitoli: [
          {
            chiave: 'prodotti',
            parte: 'inquadramento',
            titolo: 'Descrizione dei prodotti',
            dati: 'prodotti',
            testo: '',
            daCompletare: [],
            procedure: [],
          },
        ],
        dati: {
          ...dati,
          prodotti: [
            {
              nome: 'Torta <di> mele',
              campi: {
                origineMaterie: null,
                caratteristiche: null,
                trasformazione: 'Cottura in forno',
                confezionamento: null,
                distribuzione: null,
                criteri: null,
                usoPrevisto: null,
                consumatori: null,
              },
              ingredienti: ['Mele', 'Farina (in Frolla)'],
              contiene: ['Cereali contenenti glutine'],
              tracce: ['Uova'],
              completo: true,
              etichetta: {
                tipoData: 'scadenza',
                giorniDurata: 3,
                conservazione: 'In frigorifero',
                istruzioniUso: null,
              },
              aggiornatoIl: null,
            },
          ],
        },
      },
      new Date(0),
    );
    expect(d.html).toContain('<h4>Torta &lt;di&gt; mele</h4>');
    expect(d.html).toContain('<th>Trasformazione</th><td>Cottura in forno</td>');
    expect(d.html).toContain('Cereali contenenti glutine · può contenere tracce di Uova');
    expect(d.html).toContain('3 giorni (da consumarsi entro)');
    expect(d.html).toContain('<th>Conservazione e distribuzione</th><td>In frigorifero</td>');
    expect(d.html).toContain('<th>Uso previsto</th><td><span class="mancante">da completare');
  });

  it('impagina indice, parti, dati del sistema, testo e voci da completare', () => {
    const d = pdfManualeAutocontrollo({ azienda: 'Trattoria' }, manuale, new Date());
    expect(d.html).toContain('<h1>Manuale di autocontrollo</h1>');
    expect(d.html).toContain('Tipologia di attività: Ristorante (indicazione di partenza');
    expect(d.html).toContain('<li>1. Dati dell’impresa</li><li>2. Pulizia e sanificazione</li>');
    expect(d.html).toContain('<h2 class="parte">Inquadramento dell’impresa</h2>');
    expect(d.html).toContain('Trattoria &lt;Esempio&gt;');
    expect(d.html).toContain('<th>Sede legale</th><td><span class="mancante">da completare</span>');
    expect(d.html).toContain('Protocollo P-77 del 15/03/2024 · SUAP di Milano');
    expect(d.html).toContain('<strong>telefono</strong>');
    expect(d.html).not.toContain('<script>alert(1)</script>');
    expect(d.html).toContain('<li>cosa viene pulito</li>');
    expect(d.html).toContain('<li>Pulizia e sanificazione — Da adottare</li>');
    expect(d.html).toContain('Voci da completare in questo manuale: 1.');
    expect(d.piede).toContain(DISCLAIMER_EXPORT);
    expect(d.intestazione).toContain('Manuale di autocontrollo');
    expect(d.html.toLowerCase()).not.toMatch(/certificat|a norma|garantisc/);
  });

  it('stessi dati ⇒ stessa impronta; testo diverso ⇒ impronta diversa', () => {
    const a = pdfManualeAutocontrollo({ azienda: 'T' }, manuale, new Date(0));
    const b = pdfManualeAutocontrollo({ azienda: 'T' }, manuale, new Date());
    const c = pdfManualeAutocontrollo(
      { azienda: 'T' },
      { ...manuale, capitoli: manuale.capitoli.map((x) => ({ ...x, testo: 'altro' })) },
      new Date(),
    );
    expect(a.impronta).toBe(b.impronta);
    expect(c.impronta).not.toBe(a.impronta);
  });

  it('anteprima: stesso corpo del PDF con intestazione, avvertenza e nessuno script', () => {
    const d = pdfManualeAutocontrollo(
      { azienda: 'Trattoria <b>', sede: 'Centro', riferimenti: 'P.IVA 01234567890' },
      manuale,
      new Date(0),
    );
    const a = d.anteprima();
    const corpo = /<body>([\s\S]*)<\/body>/.exec(d.html)?.[1] ?? '';
    expect(corpo.length).toBeGreaterThan(100);
    expect(a).toContain(`<div class="foglio-corpo">${corpo}</div>`);
    expect(a).toContain(d.intestazione);
    expect(a).toContain('Trattoria &lt;b&gt; · Centro');
    expect(a).toContain(escapa(DISCLAIMER_EXPORT));
    expect(a).toContain('Anteprima del');
    expect(a).toContain(d.impronta);
    expect(a).not.toContain('pageNumber');
    expect(a.toLowerCase()).not.toContain('<script');
    expect(a).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(d.html).not.toContain('foglio');
  });

  it('F-403 (B-37): il SUAP scritto per intero non riceve il prefisso', () => {
    expect(suap('Milano')).toBe('SUAP di Milano');
    expect(suap('SUAP del Comune di Roma (demo)')).toBe('SUAP del Comune di Roma (demo)');
    expect(suap('suap associato')).toBe('suap associato');
  });
});
