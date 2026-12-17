/** Etichetta UE (F-304): ordine ponderale, composti, evidenza allergeni, QUID, date, mancanze. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CodiceAllergene } from './dati-normativi/allergeni-ue.js';
import {
  completaDatiEtichetta,
  componiEtichetta,
  dataEtichetta,
  elencoIngredienti,
  erroreMercato,
  ETICHETTA_VUOTA,
  etichettaVuota,
  evidenziaAllergeni,
  schemaDatiEtichetta,
  segmentiIngredienti,
  testoQuid,
  type DatiEtichetta,
  type Segmento,
} from './etichetta.js';
import type { Nutrienti } from './materie-prime.js';
import type { TraduzioniEtichetta } from './traduzioni-etichetta.js';
import type { UnitaIngrediente } from './ricette.js';

const materia = (
  nome: string,
  allergeni: CodiceAllergene[] | null = [],
  extra: { nutrienti?: Nutrienti; pesoUnitarioG?: number; tracce?: CodiceAllergene[] } = {},
) => ({
  nome,
  allergeni,
  tracce: extra.tracce ?? [],
  nutrienti: extra.nutrienti ?? {},
  riferimentoNutrienti: '100g' as const,
  pesoUnitarioG: extra.pesoUnitarioG ?? null,
  densitaGMl: null,
});
const riga = (
  quantita: number,
  unita: UnitaIngrediente,
  materiaPrimaId: string | null,
  sottoRicettaId: string | null = null,
) => ({ materiaPrimaId, sottoRicettaId, quantita, unita });
const ricetta = (
  nome: string,
  righe: ReturnType<typeof riga>[],
  resaPercentuale: number | null = null,
) => ({ nome, righe, resaPercentuale, pesoPorzioneG: null, porzioniPerRicetta: null });

/** Testo con le parti evidenziate tra asterischi. */
const comeTesto = (s: readonly Segmento[]) =>
  s.map((x) => (x.evidenza ? `*${x.testo}*` : x.testo)).join('');

const pieni: Nutrienti = {
  grassi: 1,
  grassi_saturi: 0.2,
  carboidrati: 70,
  zuccheri: 1,
  proteine: 11,
  sale: 0.01,
};
const materie = new Map([
  ['farina', materia('Farina di grano tenero tipo 00', ['glutine'], { nutrienti: pieni })],
  ['acqua', materia('Acqua', [], { nutrienti: { ...pieni, carboidrati: 0, proteine: 0 } })],
  ['mozzarella', materia('Mozzarella', ['latte'], { tracce: ['frutta_guscio'] })],
  ['pomodoro', materia('Pomodoro', [])],
  ['uova', materia('Uova', ['uova'], { pesoUnitarioG: 55 })],
  [
    'sale',
    materia('Sale', [], {
      nutrienti: {
        grassi: 0,
        grassi_saturi: 0,
        carboidrati: 0,
        zuccheri: 0,
        proteine: 0,
        sale: 100,
      },
    }),
  ],
  ['basilico', materia('Basilico', null)],
]);

describe('elencoIngredienti (art. 18, All. VII parte E)', () => {
  it('ordina per peso decrescente e somma la stessa materia prima', () => {
    const ricette = new Map([
      [
        'p',
        ricetta('Pizza', [
          riga(300, 'g', 'pomodoro'),
          riga(1, 'kg', 'farina'),
          riga(200, 'g', 'pomodoro'),
          riga(10, 'g', 'sale'),
        ]),
      ],
    ]);
    const e = elencoIngredienti('p', ricette, materie);
    expect(e.voci.map((v) => [v.nome, v.grammi])).toEqual([
      ['Farina di grano tenero tipo 00', 1000],
      ['Pomodoro', 500],
      ['Sale', 10],
    ]);
    expect(e.pesiNoti).toBe(true);
  });

  it('il semilavorato è un ingrediente composto al suo peso globale', () => {
    const ricette = new Map([
      ['impasto', ricetta('Impasto', [riga(600, 'g', 'acqua'), riga(1000, 'g', 'farina')])],
      ['pizza', ricetta('Pizza', [riga(250, 'g', 'mozzarella'), riga(400, 'g', null, 'impasto')])],
    ]);
    const e = elencoIngredienti('pizza', ricette, materie);
    expect(comeTesto(segmentiIngredienti(e.voci))).toBe(
      'Impasto (Farina di *grano* tenero tipo 00, Acqua), Mozzarella (*latte*)',
    );
  });

  it('pezzi convertiti con il peso unitario; pesi non ricavabili segnalati', () => {
    const conPeso = new Map([['r', ricetta('R', [riga(2, 'pz', 'uova'), riga(100, 'g', 'sale')])]]);
    expect(elencoIngredienti('r', conPeso, materie).voci[0]).toMatchObject({ grammi: 110 });
    const senza = new Map([['r', ricetta('R', [riga(2, 'pz', 'sale'), riga(1, 'g', 'acqua')])]]);
    const e = elencoIngredienti('r', senza, materie);
    expect(e.pesiNoti).toBe(false);
    expect(e.voci.map((v) => v.nome)).toEqual(['Acqua', 'Sale']);
  });

  it('proprietà: i pesi di ogni livello sono in ordine non crescente', () => {
    const ids = ['farina', 'acqua', 'pomodoro', 'sale', 'mozzarella'];
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.constantFrom(...ids), fc.integer({ min: 1, max: 5000 })), {
          minLength: 1,
          maxLength: 12,
        }),
        (righe) => {
          const r = new Map([
            [
              'r',
              ricetta(
                'R',
                righe.map(([id, g]) => riga(g, 'g', id)),
              ),
            ],
          ]);
          const pesi = elencoIngredienti('r', r, materie).voci.map((v) => v.grammi ?? 0);
          return pesi.every((p, i) => i === 0 || p <= (pesi[i - 1] ?? 0));
        },
      ),
    );
  });
});

describe('evidenziaAllergeni (art. 21)', () => {
  it('evidenzia la parola che richiama l’Allegato II o aggiunge la denominazione', () => {
    expect(comeTesto(evidenziaAllergeni('Farina di frumento', ['glutine']))).toBe(
      'Farina di *frumento*',
    );
    expect(comeTesto(evidenziaAllergeni('Granella di nocciole', ['frutta_guscio']))).toBe(
      'Granella di *nocciole*',
    );
    expect(comeTesto(evidenziaAllergeni('Burro', ['latte']))).toBe('Burro (*latte*)');
    expect(comeTesto(evidenziaAllergeni('Maionese', ['uova', 'senape']))).toBe(
      'Maionese (*uova*, *senape*)',
    );
    // «Latteria» inizia per «latte»: si evidenzia la parola intera.
    expect(comeTesto(evidenziaAllergeni('Formaggio di latteria', ['latte']))).toBe(
      'Formaggio di *latteria*',
    );
    expect(evidenziaAllergeni('Zucchero', [])).toEqual([{ testo: 'Zucchero', evidenza: false }]);
  });
});

describe('testoQuid (All. VIII)', () => {
  it('percentuale sugli ingredienti o sul prodotto finito con calo', () => {
    expect(testoQuid(250, 1000, null)).toBe('25%');
    expect(testoQuid(45, 1000, null)).toBe('4,5%');
    // Resa 80 %: 250 g su 800 g di prodotto finito.
    expect(testoQuid(250, 1000, 80)).toBe('31%');
    // Oltre 100 %: grammi per 100 g di prodotto finito.
    expect(testoQuid(900, 1000, 50)).toBe('180 g per 100 g di prodotto finito');
  });
});

describe('dataEtichetta (All. X)', () => {
  it('diciture e formati', () => {
    expect(dataEtichetta('scadenza', '2026-12-28', 5)).toEqual({
      dicitura: 'Da consumare entro il',
      valore: '02/01/2027',
    });
    expect(dataEtichetta('tmc', '2026-02-27', 2)).toEqual({
      dicitura: 'Da consumarsi preferibilmente entro il',
      valore: '01/03/2026',
    });
    expect(dataEtichetta('tmc_mese', '2026-12-10', 120)).toEqual({
      dicitura: 'Da consumarsi preferibilmente entro fine',
      valore: '04/2027',
    });
  });
});

describe('componiEtichetta', () => {
  const ricette = new Map([
    ['impasto', ricetta('Impasto', [riga(600, 'g', 'acqua'), riga(1000, 'g', 'farina')])],
    ['pane', ricetta('Pane', [riga(1600, 'g', null, 'impasto'), riga(20, 'g', 'sale')], 80)],
    ['pizza', ricetta('Pizza', [riga(400, 'g', null, 'impasto'), riga(100, 'g', 'basilico')])],
  ]);
  const dati = {
    ...ETICHETTA_VUOTA,
    denominazione: 'Pane comune',
    quantitaNetta: 500,
    unitaQuantita: 'g' as const,
    tipoData: 'scadenza' as const,
    giorniDurata: 3,
    conservazione: 'Conservare in luogo fresco e asciutto.',
    operatore: 'Forno Esempio, via Roma 1, Verona',
    stabilimento: 'Via dei Mulini 2, Verona',
    quid: ['impasto'],
  };

  it('etichetta completa: nessuna mancanza, QUID e nutrizione', () => {
    const e = componiEtichetta('pane', ricette, materie, dati, {
      lotto: '20261210-1',
      dataProduzione: '2026-12-10',
    });
    expect(e.mancanze).toEqual([]);
    // Resa 80 %: 1600 g di impasto per 1296 g di pane, oltre il 100 % (All. VIII p. 4 a).
    expect(comeTesto(e.ingredienti)).toBe(
      'Impasto 123 g per 100 g di prodotto finito (Farina di *grano* tenero tipo 00, Acqua), Sale',
    );
    expect(e).toMatchObject({
      denominazione: 'Pane comune',
      quantitaNetta: '500 g',
      lotto: 'L 20261210-1',
      data: { dicitura: 'Da consumare entro il', valore: '13/12/2026' },
      tracce: null,
    });
    expect(e.nutrizione?.righe.map((r) => r.nome)).toEqual([
      'Energia',
      'Grassi',
      'di cui acidi grassi saturi',
      'Carboidrati',
      'di cui zuccheri',
      'Proteine',
      'Sale',
    ]);
  });

  it('segnala ciò che manca e non inventa valori', () => {
    const e = componiEtichetta('pizza', ricette, materie, ETICHETTA_VUOTA, {
      dataProduzione: '2026-12-10',
    });
    expect(e.denominazione).toBe('Pizza');
    expect(e.data).toBeNull();
    expect(e.mancanze).toEqual([
      'denominazione',
      'quantita_netta',
      'data',
      'operatore',
      'stabilimento',
      'lotto',
      'nutrizione',
      'allergeni_non_indicati',
    ]);
  });

  it('tracce solo se richieste; lotto facoltativo con giorno e mese', () => {
    const r = new Map([['m', ricetta('M', [riga(100, 'g', 'mozzarella')])]]);
    const e = componiEtichetta(
      'm',
      r,
      materie,
      { ...dati, quid: [], mostraTracce: true, mostraNutrizione: false },
      { dataProduzione: '2026-12-10' },
    );
    expect(e.tracce).toBe('Può contenere: frutta a guscio.');
    expect(e.mancanze).toEqual([]);
  });
});

describe('dati comuni (F-335)', () => {
  const ricette = new Map([['pane', ricetta('Pane', [riga(1000, 'g', 'farina')])]]);
  const comp = (
    d: Partial<DatiEtichetta>,
    stampa: Parameters<typeof componiEtichetta>[4] = {},
    traduzioni?: TraduzioniEtichetta,
  ) => componiEtichetta('pane', ricette, materie, { ...ETICHETTA_VUOTA, ...d }, stampa, traduzioni);

  it('stabilimento: si segnala finché manca, non con «non serve» o con il marchio', () => {
    expect(comp({}).mancanze).toContain('stabilimento');
    const compilato = comp({ stabilimento: 'Via dei Mulini 2, Verona' });
    expect(compilato.stabilimento).toBe('Via dei Mulini 2, Verona');
    expect(compilato.mancanze).not.toContain('stabilimento');
    const omesso = comp({ stabilimento: 'Via dei Mulini 2, Verona', stabilimentoOmesso: true });
    expect(omesso.stabilimento).toBeNull();
    expect(omesso.mancanze).not.toContain('stabilimento');
    const conMarchio = comp({ marchioPaese: 'IT', marchioNumero: 'X 0000' });
    expect(conMarchio.marchio).toEqual({ paese: 'IT', numero: 'X 0000' });
    expect(conMarchio.mancanze).not.toContain('stabilimento');
  });

  it('il decreto vale per la vendita in Italia: in un’altra lingua non si stampa né si chiede', () => {
    const inglese: TraduzioniEtichetta = { lingua: 'en', ricette: new Map(), materie: new Map() };
    expect(comp({}, {}, inglese).mancanze).not.toContain('stabilimento');
    expect(comp({ stabilimento: 'Via dei Mulini 2, Verona' }, {}, inglese).stabilimento).toBeNull();
  });

  it('confezione minima: solo il marchio; cartello dello sfuso: né stabilimento né marchio', () => {
    const d = { stabilimento: 'Verona', marchioPaese: 'IT', marchioNumero: 'X 0000' } as const;
    expect(comp(d, { formato: 'minima' })).toMatchObject({
      stabilimento: null,
      marchio: { paese: 'IT', numero: 'X 0000' },
    });
    expect(comp(d, { formato: 'sfuso' })).toMatchObject({ stabilimento: null, marchio: null });
    expect(comp({}, { formato: 'minima' }).mancanze).not.toContain('stabilimento');
    expect(comp({}, { formato: 'sfuso' }).mancanze).not.toContain('stabilimento');
  });

  it('per 100 ml: valori per 100 g per la densità, poi arrotondati; senza densità si segnala', () => {
    const grammi = comp({});
    expect(grammi.nutrizione?.riferimento).toBe('100 g');
    expect(grammi.intestazioni.nutrizione).toBe('Dichiarazione nutrizionale per 100 g');
    // ESEMPIO – valore dimostrativo: densità usata solo per la prova.
    const millilitri = comp({ nutrizionePer: '100ml', densitaGMl: 1.1 });
    expect(millilitri.nutrizione?.riferimento).toBe('100 ml');
    expect(millilitri.intestazioni.nutrizione).toBe('Dichiarazione nutrizionale per 100 ml');
    const di = (e: typeof grammi, nome: string) =>
      e.nutrizione?.righe.find((r) => r.nome === nome)?.valore;
    expect(di(grammi, 'Carboidrati')).toBe('70 g');
    expect(di(millilitri, 'Carboidrati')).toBe('77 g');
    expect(di(millilitri, 'Proteine')).toBe('12 g');
    const senza = comp({ nutrizionePer: '100ml' });
    expect(senza.nutrizione).toBeNull();
    expect(senza.mancanze).toContain('densita');
    expect(senza.mancanze).not.toContain('nutrizione');
  });

  it('campi assenti nella richiesta: restano quelli salvati; vuoti: si svuotano', () => {
    const salvati: DatiEtichetta = {
      ...ETICHETTA_VUOTA,
      stabilimento: 'Verona',
      marchioPaese: 'IT',
      marchioNumero: 'X 0000',
    };
    const { stabilimento, marchioPaese, marchioNumero, ...senza } = ETICHETTA_VUOTA;
    expect([stabilimento, marchioPaese, marchioNumero]).toEqual([null, null, null]);
    expect(completaDatiEtichetta(schemaDatiEtichetta.parse(senza), salvati)).toEqual(salvati);
    expect(completaDatiEtichetta({ ...senza, stabilimento: null }, salvati)).toMatchObject({
      stabilimento: null,
      marchioPaese: 'IT',
    });
  });
});

describe('formati (F-305)', () => {
  const ricette = new Map([
    ['m', ricetta('Mozzarella fresca', [riga(980, 'g', 'mozzarella'), riga(20, 'g', 'sale')])],
  ]);
  const dati = {
    ...ETICHETTA_VUOTA,
    denominazione: 'Mozzarella',
    quantitaNetta: 250,
    unitaQuantita: 'g' as const,
    tipoData: 'scadenza' as const,
    giorniDurata: 5,
    conservazione: 'Conservare tra 0 e 4 °C.',
    operatore: 'Caseificio Esempio',
    stabilimento: 'Via dei Mulini 2, Verona',
    mostraNutrizione: false,
    mostraTracce: true,
  };
  const comp = (stampa: Parameters<typeof componiEtichetta>[4]) =>
    componiEtichetta('m', ricette, materie, dati, { dataProduzione: '2026-12-10', ...stampa });

  it('retro: senza denominazione e quantità (vanno sul fronte)', () => {
    const e = comp({ formato: 'retro' });
    expect(e).toMatchObject({ formato: 'retro', denominazione: null, quantitaNetta: null });
    expect(e.ingredienti.length).toBeGreaterThan(0);
    expect(e.mancanze).toEqual([]);
  });

  it('F-336: su misura è completa; gli altri modelli riportano solo la loro parte', () => {
    const completa = comp({ formato: 'completo', lotto: 'M1' });
    expect(comp({ formato: 'su_misura', lotto: 'M1' })).toEqual({
      ...completa,
      formato: 'su_misura',
    });
    const piene = (e: ReturnType<typeof comp>) =>
      Object.entries(e)
        .filter(([k]) => !['formato', 'mercato', 'lingua', 'intestazioni', 'mancanze'].includes(k))
        .filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0))
        .map(([k]) => k);
    const ingredienti = comp({ formato: 'ingredienti', lotto: 'M1' });
    expect(piene(ingredienti).filter((k) => k !== 'tracce')).toEqual(['ingredienti']);
    expect(ingredienti.ingredienti).toEqual(completa.ingredienti);
    expect(piene(comp({ formato: 'lotto_data', lotto: 'M1' })).sort()).toEqual(['data', 'lotto']);
    expect(comp({ formato: 'nutrizione' }).nutrizione).toEqual(completa.nutrizione);
    // Si segnala solo ciò che manca a questo modello; il codice solo con lotto e data.
    const vuota = (formato: 'ingredienti' | 'nutrizione' | 'lotto_data') =>
      componiEtichetta('m', ricette, materie, ETICHETTA_VUOTA, {
        formato,
        codice: 'ean13',
        dataProduzione: '2026-12-10',
      });
    expect(vuota('lotto_data').mancanze).toEqual(['data', 'lotto', 'gtin']);
    expect(vuota('ingredienti').mancanze).toEqual([]);
    expect(vuota('nutrizione').mancanze).not.toContain('gtin');
    expect(vuota('nutrizione').codice).toBeNull();
    // Senza i suoi dati un modello parziale è un riquadro bianco: non si stampa.
    expect(etichettaVuota(vuota('lotto_data'))).toBe(true);
    expect(etichettaVuota(vuota('ingredienti'))).toBe(false);
    expect(etichettaVuota(completa)).toBe(false);
    // I soli valori nutrizionali ci sono anche se l'etichetta completa non li riporta.
    const spenta = componiEtichetta(
      'm',
      ricette,
      materie,
      { ...ETICHETTA_VUOTA, mostraNutrizione: false },
      { formato: 'nutrizione' },
    );
    expect(spenta.nutrizione).toEqual(vuota('nutrizione').nutrizione);
    expect(spenta.mancanze).toEqual(vuota('nutrizione').mancanze);
  });

  it('minima (< 10 cm²): «Contiene», niente elenco né lotto', () => {
    const e = comp({ formato: 'minima' });
    expect(e).toMatchObject({
      denominazione: 'Mozzarella',
      ingredienti: [],
      contiene: 'Contiene: latte.',
      lotto: null,
      operatore: null,
      quantitaNetta: '250 g',
      data: { dicitura: 'Da consumare entro il', valore: '15/12/2026' },
    });
    expect(
      componiEtichetta('m', ricette, materie, ETICHETTA_VUOTA, { formato: 'minima' }).mancanze,
    ).toEqual(['denominazione', 'quantita_netta', 'data']);
  });

  it('sfuso: cartello con ingredienti e prezzo al kg, senza data né lotto', () => {
    const e = comp({ formato: 'sfuso', prezzoKg: 12.5 });
    expect(e).toMatchObject({
      quantitaNetta: null,
      data: null,
      lotto: null,
      operatore: null,
      conservazione: 'Conservare tra 0 e 4 °C.',
      tracce: 'Può contenere: frutta a guscio.',
      prezzo: { perKg: '€ 12,50/kg', totale: null },
    });
    expect(comeTesto(e.ingredienti)).toBe('Mozzarella (*latte*), Sale');
    expect(
      componiEtichetta('m', ricette, materie, ETICHETTA_VUOTA, { formato: 'sfuso' }).mancanze,
    ).toEqual(['denominazione']);
  });

  it('peso variabile: peso pesato e prezzo totale al centesimo', () => {
    const e = comp({ formato: 'peso_variabile', pesoNettoG: 437, prezzoKg: 12.35, lotto: 'X' });
    expect(e).toMatchObject({
      quantitaNetta: '437 g',
      prezzo: { perKg: '€ 12,35/kg', totale: '€ 5,40' },
    });
    expect(e.mancanze).toEqual([]);
    // Senza peso alla stampa manca la quantità netta, anche se è salvata.
    expect(comp({ formato: 'peso_variabile' }).mancanze).toEqual(['quantita_netta']);
  });
});

describe('codici GS1 in etichetta (F-306)', () => {
  const ricette = new Map([['m', ricetta('M', [riga(100, 'g', 'mozzarella')])]]);
  const dati = {
    ...ETICHETTA_VUOTA,
    denominazione: 'Mozzarella',
    quantitaNetta: 125,
    unitaQuantita: 'g' as const,
    tipoData: 'tmc_mese' as const,
    giorniDurata: 40,
    operatore: 'Caseificio',
    stabilimentoOmesso: true,
    mostraNutrizione: false,
    gtin: '9520123456788',
  };
  const comp = (stampa: Parameters<typeof componiEtichetta>[4], d: DatiEtichetta = dati) =>
    componiEtichetta('m', ricette, materie, d, { dataProduzione: '2026-12-10', ...stampa });

  it('EAN-13, GS1-128 con l’ultimo giorno del mese e Digital Link con peso e lotto', () => {
    expect(comp({ codice: 'ean13', lotto: 'A1' }).codice).toEqual({
      tipo: 'ean13',
      valore: '9520123456788',
      testo: '9520123456788',
    });
    // 10/12/2026 + 40 giorni = 19/01/2027 → «entro fine 01/2027» → (15)270131.
    expect(comp({ codice: 'gs1_128', lotto: 'A1' }).codice?.valore).toBe(
      '(01)09520123456788(15)270131(10)A1',
    );
    expect(
      comp({ codice: 'digital_link', formato: 'peso_variabile', pesoNettoG: 437, lotto: 'A/1' })
        .codice?.valore,
    ).toBe('https://id.gs1.org/01/09520123456788/10/A%2F1?15=270131&3103=000437');
  });

  it('senza GTIN (o EAN-13 con GTIN-8) segnala la mancanza; mai sul cartello sfuso', () => {
    const senza = comp({ codice: 'gs1_128', lotto: 'A1' }, { ...dati, gtin: null });
    expect(senza.codice).toBeNull();
    expect(senza.mancanze).toEqual(['gtin']);
    expect(comp({ codice: 'ean13', lotto: 'A1' }, { ...dati, gtin: '96385074' }).mancanze).toEqual([
      'gtin',
    ]);
    expect(comp({ codice: 'ean13', formato: 'sfuso' }).codice).toBeNull();
    expect(comp({ lotto: 'A1' }).codice).toBeNull();
    const spazio = comp({ codice: 'gs1_128', lotto: 'A 1' });
    expect(spazio.codice?.valore).toBe('(01)09520123456788(15)270131');
    expect(spazio.mancanze).toEqual(['lotto_codice']);
  });
});

describe('etichetta multilingua (F-311)', () => {
  const ricette = new Map([
    ['impasto', ricetta('Impasto', [riga(600, 'g', 'acqua'), riga(1000, 'g', 'farina')])],
    ['pane', ricetta('Pane', [riga(1600, 'g', null, 'impasto'), riga(20, 'g', 'sale')], 80)],
  ]);
  const dati = {
    ...ETICHETTA_VUOTA,
    denominazione: 'Pane comune',
    quantitaNetta: 0.5,
    unitaQuantita: 'g' as const,
    tipoData: 'scadenza' as const,
    giorniDurata: 3,
    conservazione: 'Conservare in luogo fresco e asciutto.',
    operatore: 'Forno Esempio, via Roma 1, Verona',
    stabilimento: 'Via dei Mulini 2, Verona',
    quid: ['impasto'],
    mostraNutrizione: true,
  };
  const inglese = (materieEn: [string, string][]): TraduzioniEtichetta => ({
    lingua: 'en',
    ricette: new Map([
      ['impasto', { nome: 'Dough', conservazione: null, istruzioniUso: null }],
      [
        'pane',
        { nome: 'Common bread', conservazione: 'Store in a cool dry place.', istruzioniUso: null },
      ],
    ]),
    materie: new Map(materieEn),
  });
  const stampa = { lotto: 'X1', dataProduzione: '2026-12-10' };

  it('inglese: diciture ufficiali, testi tradotti, allergeni con le parole inglesi', () => {
    const e = componiEtichetta(
      'pane',
      ricette,
      materie,
      dati,
      stampa,
      inglese([
        ['farina', 'Soft wheat flour type 00'],
        ['acqua', 'Water'],
        ['sale', 'Salt'],
      ]),
    );
    expect(e.mancanze).toEqual([]);
    expect(e.lingua).toBe('en');
    expect(e.intestazioni).toEqual({
      ingredienti: 'Ingredients:',
      nutrizione: 'Nutrition declaration per 100 g',
    });
    expect(comeTesto(e.ingredienti)).toBe(
      'Dough 123 g / 100 g (Soft *wheat* flour type 00, Water), Salt',
    );
    expect(e).toMatchObject({
      denominazione: 'Common bread',
      conservazione: 'Store in a cool dry place.',
      quantitaNetta: '0.5 g',
      data: { dicitura: 'Use by', valore: '13/12/2026' },
    });
    expect(e.nutrizione?.righe.map((r) => r.nome)).toEqual([
      'Energy',
      'Fat',
      'of which saturates',
      'Carbohydrate',
      'of which sugars',
      'Protein',
      'Salt',
    ]);
  });

  it('traduzione mancante: resta l’italiano e si segnala', () => {
    const e = componiEtichetta(
      'pane',
      ricette,
      materie,
      dati,
      stampa,
      inglese([
        ['farina', 'Soft wheat flour type 00'],
        ['acqua', 'Water'],
      ]),
    );
    expect(e.mancanze).toEqual(['traduzione']);
    expect(comeTesto(e.ingredienti)).toMatch(/, Sale$/);
  });

  it('tedesco: allergene non riconosciuto nel nome ⇒ denominazione aggiunta in grassetto', () => {
    const e = componiEtichetta('pane', ricette, materie, dati, stampa, {
      lingua: 'de',
      ricette: new Map([
        ['impasto', { nome: 'Teig', conservazione: null, istruzioniUso: null }],
        ['pane', { nome: 'Brot', conservazione: 'Kühl lagern.', istruzioniUso: null }],
      ]),
      materie: new Map([
        ['farina', 'Weichweizenmehl Type 00'],
        ['acqua', 'Wasser'],
        ['sale', 'Salz'],
      ]),
    });
    expect(comeTesto(e.ingredienti)).toContain('Weichweizenmehl Type 00 (*Gluten*)');
    expect(e.data?.dicitura).toBe('Zu verbrauchen bis');
    expect(e.intestazioni.ingredienti).toBe('Zutaten:');
  });
});

describe('Regno Unito e Svizzera (F-337)', () => {
  const ricette = new Map([
    ['m', ricetta('Mozzarella', [riga(980, 'g', 'mozzarella'), riga(20, 'g', 'sale')])],
  ]);
  const dati: DatiEtichetta = {
    ...ETICHETTA_VUOTA,
    denominazione: 'Mozzarella',
    quantitaNetta: 250,
    unitaQuantita: 'g',
    tipoData: 'scadenza',
    giorniDurata: 5,
    conservazione: 'Conservare tra 0 e 4 °C.',
    operatore: 'Caseificio Esempio, Verona',
    mostraNutrizione: false,
  };
  const traduzione = (lingua: 'en' | 'de' | 'fr'): TraduzioniEtichetta => ({
    lingua,
    ricette: new Map([['m', { nome: 'Mozzarella', conservazione: '0–4 °C', istruzioniUso: null }]]),
    materie: new Map([
      ['mozzarella', 'Mozzarella'],
      ['sale', 'X'],
    ]),
  });
  const comp = (
    d: Partial<DatiEtichetta>,
    stampa: Parameters<typeof componiEtichetta>[4],
    t?: TraduzioniEtichetta,
  ) =>
    componiEtichetta(
      'm',
      ricette,
      materie,
      { ...dati, ...d },
      { lotto: 'A1', dataProduzione: '2026-12-10', ...stampa },
      t,
    );

  it('Unione europea: i dati degli altri paesi non compaiono e non si chiedono', () => {
    const e = comp(
      {
        stabilimento: 'Verona',
        importatoreUk: 'Esempio Ltd',
        paeseProduzione: 'IT',
        origineIngredienti: 'latte: Italia',
        contaminazioni: ['soia'],
      },
      {},
    );
    expect(e).toMatchObject({
      mercato: 'ue',
      importatore: null,
      produzione: null,
      origineIngredienti: null,
      tracce: null,
      mancanze: [],
    });
  });

  it('Regno Unito: importatore accanto all’operatore, stabilimento italiano no', () => {
    const uk = { mercato: 'uk', lingua: 'en' } as const;
    expect(comp({}, uk, traduzione('en')).mancanze).toEqual(['importatore_uk']);
    const e = comp(
      { importatoreUk: 'Esempio Ltd, London', stabilimento: 'Verona', paeseProduzione: 'IT' },
      uk,
      traduzione('en'),
    );
    expect(e).toMatchObject({
      mancanze: [],
      stabilimento: null,
      produzione: null,
      importatore: { voce: 'Imported by:', testo: 'Esempio Ltd, London' },
    });
  });

  it('Svizzera: paese di produzione nella lingua, per i trasformati anche «UE»', () => {
    const voce = (lingua: 'it' | 'de' | 'fr', paeseProduzione: 'IT' | 'EU') =>
      comp(
        { paeseProduzione, contaminazioni: [] },
        { mercato: 'ch', lingua },
        lingua === 'it' ? undefined : traduzione(lingua),
      ).produzione;
    expect(voce('it', 'IT')).toEqual({ voce: 'Paese di produzione:', testo: 'Italia' });
    expect(voce('de', 'IT')).toEqual({ voce: 'Produktionsland:', testo: 'Italien' });
    expect(voce('fr', 'IT')).toEqual({ voce: 'Pays de production :', testo: 'Italie' });
    expect(voce('it', 'EU')?.testo).toBe('UE');
    expect(voce('de', 'EU')?.testo).toBe('EU');
  });

  it('Svizzera: segnala paese e contaminazioni da valutare, non lo stabilimento', () => {
    expect(comp({}, { mercato: 'ch' }).mancanze).toEqual(['paese_produzione', 'contaminazioni']);
    const e = comp({ paeseProduzione: 'IT', contaminazioni: [] }, { mercato: 'ch' });
    expect(e.mancanze).toEqual([]);
    expect(e.tracce).toBeNull();
  });

  it('Svizzera: «Può contenere» con le contaminazioni sopra soglia, mai gli ingredienti', () => {
    const base = { paeseProduzione: 'IT' } as const;
    const sopra = comp({ ...base, contaminazioni: ['soia', 'latte'] }, { mercato: 'ch' });
    expect(sopra.tracce).toMatch(/^Può contenere/);
    expect(sopra.tracce).toContain('soia');
    expect(sopra.tracce).not.toContain('latte');
    // Le tracce delle schede sotto soglia sono facoltative: si aggiungono solo se richieste.
    expect(sopra.tracce).not.toContain('guscio');
    const tutte = comp(
      { ...base, contaminazioni: ['soia'], mostraTracce: true },
      { mercato: 'ch' },
    );
    expect(tutte.tracce).toContain('soia');
    expect(tutte.tracce).toContain('guscio');
    expect(
      comp({ ...base, contaminazioni: ['soia'] }, { mercato: 'ch', formato: 'minima' }).tracce,
    ).toBe(sopra.tracce);
  });

  it('Svizzera: l’origine degli ingredienti non è tradotta, in tedesco e francese si segnala', () => {
    const d = {
      paeseProduzione: 'IT',
      contaminazioni: [],
      origineIngredienti: 'latte: Italia',
    } as const;
    const it_ = comp({ ...d, contaminazioni: [] }, { mercato: 'ch' });
    expect(it_.origineIngredienti).toEqual({
      voce: 'Origine degli ingredienti:',
      testo: 'latte: Italia',
    });
    expect(it_.mancanze).toEqual([]);
    const de = comp(
      { ...d, contaminazioni: [] },
      { mercato: 'ch', lingua: 'de' },
      traduzione('de'),
    );
    expect(de.origineIngredienti?.voce).toBe('Herkunft der Zutaten:');
    expect(de.mancanze).toEqual(['traduzione']);
  });

  it('lingue e formati ammessi per paese', () => {
    expect(erroreMercato({})).toBeNull();
    expect(erroreMercato({ lingua: 'es' })).toBeNull();
    expect(erroreMercato({ mercato: 'uk' })).toBe('lingua');
    expect(erroreMercato({ mercato: 'uk', lingua: 'en' })).toBeNull();
    expect(erroreMercato({ mercato: 'ch' })).toBeNull();
    expect(erroreMercato({ mercato: 'ch', lingua: 'en' })).toBe('lingua');
    expect(erroreMercato({ mercato: 'ch', formato: 'sfuso' })).toBe('formato');
    expect(erroreMercato({ mercato: 'ue', formato: 'sfuso' })).toBeNull();
  });

  it('campi assenti nella richiesta: restano quelli salvati, la lista vuota vale come valutata', () => {
    const salvati: DatiEtichetta = {
      ...ETICHETTA_VUOTA,
      importatoreUk: 'Esempio Ltd',
      paeseProduzione: 'IT',
      contaminazioni: ['soia'],
    };
    const vecchia = {
      ...ETICHETTA_VUOTA,
      importatoreUk: undefined,
      paeseProduzione: undefined,
      origineIngredienti: undefined,
      contaminazioni: undefined,
    };
    expect(completaDatiEtichetta(schemaDatiEtichetta.parse(vecchia), salvati)).toEqual(salvati);
    expect(
      completaDatiEtichetta({ ...vecchia, contaminazioni: [] }, salvati).contaminazioni,
    ).toEqual([]);
    expect(
      schemaDatiEtichetta.safeParse({ ...ETICHETTA_VUOTA, paeseProduzione: 'ZZ' }).success,
    ).toBe(false);
  });
});
