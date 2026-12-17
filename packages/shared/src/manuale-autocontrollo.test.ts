import { describe, expect, it } from 'vitest';
import {
  CAPITOLI_MANUALE,
  capitoliPerTipologia,
  componiCapitoli,
  contenutoManualeAutocontrollo,
  PARTI_MANUALE,
  procedureDelCapitolo,
  prodottiDelManuale,
  schemaSalvaManualeAutocontrollo,
  testiDiPartenza,
  type DatiManuale,
} from './manuale-autocontrollo.js';
import { DA_DEFINIRE, modelloProcedura, TIPOLOGIE_ATTIVITA } from './procedure.js';

const vuoti: DatiManuale = {
  impresa: {
    ragioneSociale: 'Trattoria',
    piva: null,
    codiceFiscale: null,
    sedeLegale: null,
    numeroRea: null,
    cameraCommercio: null,
    pec: null,
    titolare: null,
    sede: { nome: 'Centro', indirizzo: null, numeroRegistrazione: null, telefono: null },
    scia: null,
  },
  locali: [],
  attrezzature: [],
  organigramma: { responsabili: [], addetti: [] },
  piano: null,
  pulizie: [],
  strumenti: [],
  fornitori: [],
  analisi: [],
  formazione: { addetti: 0, attestati: 0, scaduti: 0, addettiSenzaAttestato: 0 },
  procedure: [],
  registri: { modelli: [], punti: [] },
  riesame: null,
  prodotti: [],
};

describe('struttura del manuale di autocontrollo (F-210)', () => {
  it('segue il §21 del Word (A–G) e poi prerequisiti, procedure, registrazioni e verifica', () => {
    const chiavi = CAPITOLI_MANUALE.map((c) => c.chiave);
    expect(new Set(chiavi).size).toBe(chiavi.length);
    expect(chiavi.slice(0, 7)).toEqual([
      'dati_impresa',
      'descrizione_attivita',
      'planimetria',
      'organigramma',
      'prodotti',
      'diagramma_flusso',
      'analisi_pericoli',
    ]);
    expect(chiavi.at(-1)).toBe('verifica');
    const parti = new Set(PARTI_MANUALE.map((p) => p.chiave));
    for (const c of CAPITOLI_MANUALE) {
      expect(parti.has(c.parte), c.chiave).toBe(true);
      expect(c.paragrafiWord.length, c.chiave).toBeGreaterThan(0);
      expect(c.guida.length, c.chiave).toBeGreaterThan(0);
      for (const k of c.procedure) expect(modelloProcedura(k), `${c.chiave} ${k}`).toBeDefined();
    }
  });

  it('nessun testo di partenza contiene valori numerici o diciture di conformità', () => {
    for (const c of CAPITOLI_MANUALE) {
      const testo = `${c.titolo}\n${c.guida}`;
      expect(testo, c.chiave).not.toMatch(/\d/);
      expect(testo, c.chiave).not.toMatch(/°|\bgradi\b|\bminuti\b|\bore\b|\bgiorni\b|\bppm\b/i);
      expect(testo.toLowerCase(), c.chiave).not.toMatch(/certificat|a norma|conforme|garantisc/);
    }
    // Dove servono valori c'è il segnaposto per il consulente.
    expect(CAPITOLI_MANUALE.find((c) => c.chiave === 'temperature')?.guida).toContain(DA_DEFINIRE);
  });

  it('la tipologia sceglie le procedure proposte (filtro di partenza del catalogo F-231)', () => {
    for (const t of TIPOLOGIE_ATTIVITA) expect(capitoliPerTipologia(t).length).toBeGreaterThan(20);
    const temperature = CAPITOLI_MANUALE.find((c) => c.chiave === 'temperature');
    if (!temperature) throw new Error('capitolo mancante');
    expect(procedureDelCapitolo(temperature, 'negozio')).not.toContain('cottura');
    expect(procedureDelCapitolo(temperature, 'ristorante')).toContain('cottura');
    expect(procedureDelCapitolo(temperature, 'bar')).toContain('somministrazione');
    expect(Object.keys(testiDiPartenza('bar'))).toContain('temperature');
  });
});

describe('composizione dei capitoli', () => {
  it('senza dati mostra cosa manca, senza inventare nulla', () => {
    const capitoli = componiCapitoli('ristorante', {}, vuoti);
    const di = (k: string) => capitoli.find((c) => c.chiave === k);
    expect(di('dati_impresa')?.daCompletare).toEqual(
      expect.arrayContaining(['Partita IVA o codice fiscale dell’impresa', 'Indirizzo della sede']),
    );
    expect(di('diagramma_flusso')?.daCompletare).toContain('Piano HACCP approvato');
    expect(di('pulizia')?.daCompletare).toContain('Piano di pulizia della sede');
    expect(di('pulizia')?.daCompletare).toContain(
      'Procedura «Pulizia e sanificazione» da adottare',
    );
    expect(di('temperature')?.daCompletare).toContain('Valori segnati «da definire»');
    expect(di('verifica')?.daCompletare).toContain('Riesame periodico del piano firmato');
    // Senza bozza il testo è quello di partenza.
    expect(di('prodotti')?.testo).toBe(
      CAPITOLI_MANUALE.find((c) => c.chiave === 'prodotti')?.guida,
    );
  });

  it('con i dati e le procedure in vigore le voci spariscono; il testo vuoto è da completare', () => {
    const d: DatiManuale = {
      ...vuoti,
      impresa: {
        ...vuoti.impresa,
        piva: '01234567890',
        sedeLegale: 'Via Roma',
        titolare: 'Marco Bianchi',
        sede: { ...vuoti.impresa.sede, indirizzo: 'Via Roma', numeroRegistrazione: 'R-1' },
      },
      pulizie: [
        {
          locale: 'Cucina',
          superficie: 'Piano',
          attivita: 'pulizia',
          prodotto: null,
          metodo: null,
        },
      ],
      procedure: [
        {
          id: '00000000-0000-4000-8000-000000000001',
          titolo: 'Pulizia della cucina',
          modelloCodice: 'pulizia-sanificazione',
          aziendale: false,
          versione: 1,
          approvataIl: '2026-12-01',
        },
        {
          id: '00000000-0000-4000-8000-000000000002',
          titolo: 'Allergeni',
          modelloCodice: 'gestione-allergeni',
          aziendale: true,
          versione: null,
          approvataIl: null,
        },
      ],
    };
    const capitoli = componiCapitoli('ristorante', { pulizia: 'Testo nostro', acqua: '' }, d);
    const di = (k: string) => capitoli.find((c) => c.chiave === k);
    expect(di('dati_impresa')?.daCompletare).toEqual([]);
    expect(di('pulizia')?.daCompletare).toEqual([]);
    expect(di('pulizia')?.testo).toBe('Testo nostro');
    expect(di('pulizia')?.procedure).toEqual([
      {
        codice: 'pulizia-sanificazione',
        titolo: 'Pulizia della cucina',
        stato: 'in_vigore',
        proceduraId: '00000000-0000-4000-8000-000000000001',
      },
    ]);
    expect(di('allergeni')?.procedure[0]?.stato).toBe('bozza');
    expect(di('allergeni')?.daCompletare).toContain('Approvazione della procedura «Allergeni»');
    expect(di('acqua')?.daCompletare).toContain('Testo del capitolo');
  });

  it('il salvataggio accetta solo capitoli esistenti e tipologie note', () => {
    expect(
      schemaSalvaManualeAutocontrollo.safeParse({ tipologia: 'bar', capitoli: { acqua: 'x' } })
        .success,
    ).toBe(true);
    expect(
      schemaSalvaManualeAutocontrollo.safeParse({ tipologia: 'bar', capitoli: { boh: 'x' } })
        .success,
    ).toBe(false);
    expect(schemaSalvaManualeAutocontrollo.safeParse({ tipologia: 'pizzeria' }).success).toBe(
      false,
    );
  });

  it('contenuto del PDF e dell’anteprima: una sola composizione', () => {
    const testi = { descrizione_attivita: 'Cucina tradizionale' };
    const c = contenutoManualeAutocontrollo('bar', testi, vuoti);
    expect(c.titolo).toBe('Manuale di autocontrollo');
    expect(c.tipologia).toBe('Bar');
    expect(c.parti).toBe(PARTI_MANUALE);
    expect(c.capitoli).toEqual(componiCapitoli('bar', testi, vuoti));
    expect(c.dati).toBe(vuoti);
    expect(c.capitoli.find((x) => x.chiave === 'descrizione_attivita')?.testo).toBe(
      'Cucina tradizionale',
    );
    expect(contenutoManualeAutocontrollo('bar', testi, vuoti)).toEqual(c);
  });
});

describe('schede prodotto nel capitolo «Descrizione dei prodotti» (F-322 → F-210)', () => {
  const ricetta = (id: string, nome: string, tipo: string, attiva = true) => ({
    id,
    nome,
    tipo,
    attiva,
    resaPercentuale: null,
    pesoPorzioneG: null,
    porzioniPerRicetta: null,
  });
  const materia = (id: string, nome: string, allergeni: string[] | null) => ({
    id,
    nome,
    scheda: {
      nutrienti: null,
      riferimentoNutrienti: '100g',
      allergeni,
      tracce: [],
      pesoUnitarioG: null,
      densitaGMl: null,
    },
  });
  const grafo = {
    ricette: [
      ricetta('r-torta', 'Torta di mele', 'prodotto'),
      ricetta('r-base', 'Pasta frolla', 'semilavorato'),
      ricetta('r-pane', 'Pane', 'prodotto'),
      ricetta('r-vecchio', 'Biscotti', 'prodotto', false),
    ],
    righe: [
      {
        ricettaId: 'r-torta',
        materiaPrimaId: 'm-mele',
        sottoRicettaId: null,
        quantita: 1,
        unita: 'kg',
      },
      {
        ricettaId: 'r-torta',
        materiaPrimaId: null,
        sottoRicettaId: 'r-base',
        quantita: 1,
        unita: 'kg',
      },
      {
        ricettaId: 'r-base',
        materiaPrimaId: 'm-farina',
        sottoRicettaId: null,
        quantita: 1,
        unita: 'kg',
      },
      {
        ricettaId: 'r-pane',
        materiaPrimaId: 'm-lievito',
        sottoRicettaId: null,
        quantita: 1,
        unita: 'kg',
      },
    ],
    materie: [
      materia('m-mele', 'Mele', []),
      materia('m-farina', 'Farina di grano', ['glutine']),
      materia('m-lievito', 'Lievito', null),
    ],
  };
  const campiVuoti = {
    origineMaterie: null,
    caratteristiche: null,
    trasformazione: null,
    confezionamento: null,
    distribuzione: null,
    criteri: null,
    usoPrevisto: null,
  };

  it('solo i prodotti attivi, per nome, con allergeni per nome ed etichetta', () => {
    const prodotti = prodottiDelManuale({
      grafo,
      schede: [
        {
          ricettaId: 'r-torta',
          aggiornatoIl: new Date('2026-12-01T10:00:00Z'),
          ...campiVuoti,
          consumatori: 'Tutti',
        },
      ],
      etichette: new Map([
        [
          'r-torta',
          {
            denominazione: null,
            quantitaNetta: null,
            unitaQuantita: null,
            tipoData: 'scadenza',
            giorniDurata: 3,
            conservazione: 'In frigorifero',
            istruzioniUso: null,
            operatore: null,
            origine: null,
            quid: [],
            mostraNutrizione: false,
            mostraTracce: false,
            stabilimento: null,
            stabilimentoOmesso: false,
            marchioPaese: null,
            marchioNumero: null,
            nutrizionePer: '100g',
            densitaGMl: null,
            importatoreUk: null,
            paeseProduzione: null,
            origineIngredienti: null,
            contaminazioni: null,
          },
        ],
      ]),
    });
    expect(prodotti.map((p) => p.nome)).toEqual(['Pane', 'Torta di mele']);
    const [pane, torta] = prodotti;
    expect(torta?.contiene).toEqual(['Cereali contenenti glutine']);
    expect(torta?.ingredienti).toContain('Farina di grano (in Pasta frolla)');
    expect(torta?.campi.consumatori).toBe('Tutti');
    expect(torta?.etichetta).toMatchObject({ tipoData: 'scadenza', giorniDurata: 3 });
    expect(torta?.completo).toBe(true);
    // Lievito senza dati sugli allergeni: incompleto; scheda mai compilata.
    expect(pane?.completo).toBe(false);
    expect(pane?.aggiornatoIl).toBeNull();
    expect(pane?.etichetta).toBeNull();

    const capitolo = componiCapitoli('ristorante', {}, { ...vuoti, prodotti }).find(
      (c) => c.chiave === 'prodotti',
    );
    expect(capitolo?.dati).toBe('prodotti');
    expect(capitolo?.daCompletare).toEqual(
      expect.arrayContaining([
        'Schede prodotto da compilare (1)',
        'Allergeni di alcune materie prime',
      ]),
    );
  });

  it('senza prodotti il capitolo lo segnala', () => {
    const capitolo = componiCapitoli('ristorante', {}, vuoti).find((c) => c.chiave === 'prodotti');
    expect(capitolo?.daCompletare).toContain('Prodotti finiti (ricette di tipo «prodotto»)');
  });
});
