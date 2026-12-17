/**
 * F-336: la stima di `adattaEtichetta` (larghezze dei caratteri) contro l'impaginazione vera di
 * Chromium: se la stima dice che l'etichetta ci sta, nel PDF nessun testo esce dal riquadro.
 * Serve Chromium (come CI).
 */
import { existsSync } from 'node:fs';
import {
  FORMATI_ETICHETTA_PDF,
  pdfEtichetta,
  pdfFoglioEtichette,
  type DatiEtichettaPdf,
} from '@haccp/pdf-templates';
import {
  adattaEtichetta,
  CORPO_FORMATO_ETICHETTA,
  FORMATI_ADATTABILI,
  type EtichettaComposta,
} from '@haccp/shared';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OPZIONI_CONTESTO_PDF, stampanteChromium, testoTagliato, TestoTagliato } from './pdf.js';

const eseguibile = process.env['CHROMIUM_PATH'] ?? chromium.executablePath();
const ADESSO = new Date('2026-12-17T10:00:00Z');
const AZIENDA = { azienda: 'Forno Esempio' };

const testo = (t: string, evidenza = false) => ({ testo: t, evidenza });
/** Etichetta piena, con parole lunghe, accenti, simboli e allergeni in grassetto. */
const PIENA: EtichettaComposta = {
  formato: 'su_misura',
  mercato: 'ue',
  lingua: 'it',
  intestazioni: {
    ingredienti: 'Ingredienti:',
    nutrizione: 'Dichiarazione nutrizionale per 100 g',
  },
  denominazione: 'Torta salata di verdure con ricotta, parmigiano e spinaci freschi',
  ingredienti: [
    testo('Pasta sfoglia (farina di '),
    testo('frumento', true),
    testo(', '),
    testo('burro', true),
    testo(', acqua, sale), spinaci 22%, ricotta ('),
    testo('latte', true),
    testo(', sale, correttore di acidità: acido citrico), '),
    testo('uova', true),
    testo(', Parmigiano Reggiano DOP ('),
    testo('latte', true),
    testo(', sale, caglio), zucchine, carote, cipolla, olio extravergine d’oliva, noce moscata'),
  ],
  contiene: null,
  tracce: 'Può contenere: frutta a guscio, soia, sedano.',
  quantitaNetta: '350 g',
  prezzo: null,
  data: { dicitura: 'Da consumarsi preferibilmente entro il', valore: '09/01/2027' },
  lotto: 'L 2026-351/B',
  conservazione: 'Conservare in frigorifero. Una volta aperto consumare entro 2 giorni.',
  istruzioniUso: 'Scaldare in forno già caldo per 10–12 minuti.',
  operatore: 'Forno Esempio S.r.l., via dei Mulini 12, 37100 Città di Esempio',
  stabilimento: 'Laboratorio di Esempio, via dell’Artigianato 4, Città di Esempio',
  marchio: { paese: 'IT', numero: 'X 0000' },
  origine: null,
  importatore: null,
  produzione: null,
  origineIngredienti: null,
  nutrizione: {
    riferimento: '100 g',
    righe: [
      { nome: 'Energia', valore: '1046 kJ / 250 kcal', diCui: false },
      { nome: 'Grassi', valore: '15 g', diCui: false },
      { nome: 'di cui acidi grassi saturi', valore: '7,2 g', diCui: true },
      { nome: 'Carboidrati', valore: '18 g', diCui: false },
      { nome: 'di cui zuccheri', valore: '2,1 g', diCui: true },
      { nome: 'Proteine', valore: '9,4 g', diCui: false },
      { nome: 'Sale', valore: '1,1 g', diCui: false },
    ],
  },
  codice: null,
  mancanze: [],
};
const SOLA: Partial<EtichettaComposta> = {
  denominazione: null,
  ingredienti: [],
  tracce: null,
  quantitaNetta: null,
  data: null,
  lotto: null,
  conservazione: null,
  istruzioniUso: null,
  operatore: null,
  stabilimento: null,
  marchio: null,
  nutrizione: null,
};
const CASI: [string, EtichettaComposta][] = [
  ['completa', PIENA],
  ['con EAN-13', { ...PIENA, codice: { tipo: 'ean13', valore: '9520123456788', testo: '' } }],
  [
    'con GS1-128',
    {
      ...PIENA,
      nutrizione: null,
      codice: { tipo: 'gs1_128', valore: '(01)09520123456788(10)B1', testo: '' },
    },
  ],
  [
    'con QR',
    {
      ...PIENA,
      codice: {
        tipo: 'digital_link',
        valore: 'https://id.gs1.org/01/09520123456788/10/B1',
        testo: 'https://id.gs1.org/01/09520123456788/10/B1',
      },
    },
  ],
  [
    'solo ingredienti',
    {
      ...PIENA,
      ...SOLA,
      formato: 'ingredienti',
      ingredienti: PIENA.ingredienti,
      tracce: PIENA.tracce,
    },
  ],
  ['solo nutrizione', { ...PIENA, ...SOLA, formato: 'nutrizione', nutrizione: PIENA.nutrizione }],
  [
    'solo lotto e data',
    { ...PIENA, ...SOLA, formato: 'lotto_data', data: PIENA.data, lotto: PIENA.lotto },
  ],
];
const MISURE = [
  [15, 60],
  [25, 25],
  [40, 25],
  [50, 30],
  [58, 40],
  [60, 60],
  [70, 50],
  [80, 80],
  [100, 100],
  [100, 150],
  [150, 60],
] as const;

describe('F-336: caratteri e misure dei modelli', () => {
  it('corpo di partenza uguale nei modelli PDF', () => {
    for (const [formato, pt] of Object.entries(CORPO_FORMATO_ETICHETTA))
      expect(FORMATI_ETICHETTA_PDF[formato as keyof typeof FORMATI_ETICHETTA_PDF].pt, formato).toBe(
        pt,
      );
    expect(FORMATI_ADATTABILI).toHaveLength(4);
  });
});

describe.skipIf(!existsSync(eseguibile))('F-336: stima contro impaginazione di Chromium', () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true, executablePath: eseguibile });
  }, 60_000);
  afterAll(async () => {
    await browser.close();
  });

  it('se la stima dice che ci sta, nessun testo esce', async () => {
    const contesto = await browser.newContext(OPZIONI_CONTESTO_PDF);
    const pagina = await contesto.newPage();
    let entrate = 0;
    let inRiga = 0;
    for (const [nome, e] of CASI)
      for (const [larghezzaMm, altezzaMm] of MISURE)
        for (const confezionePiccola of [false, true]) {
          const esito = adattaEtichetta(e, { larghezzaMm, altezzaMm }, { confezionePiccola });
          if (!esito.entra) {
            expect(esito.blocchi.length, nome).toBeGreaterThan(0);
            continue;
          }
          entrate += 1;
          if (esito.adattamento.nutrizioneInRiga) inRiga += 1;
          const d = pdfEtichetta(AZIENDA, { ...e, adattamento: esito.adattamento }, ADESSO);
          await pagina.setContent(d.html, { waitUntil: 'load' });
          expect(
            await testoTagliato(pagina, d.nonTagliare ?? ''),
            `${nome} ${String(larghezzaMm)}×${String(altezzaMm)} a ${String(esito.adattamento.pt)} pt`,
          ).toBe(false);
        }
    expect(entrate).toBeGreaterThan(40);
    expect(inRiga).toBeGreaterThan(0);
    await contesto.close();
  }, 120_000);

  it('il worker non produce un PDF con il testo tagliato', async () => {
    const stampante = stampanteChromium(eseguibile);
    const foglio = {
      paginaLarghezzaMm: 40,
      paginaAltezzaMm: 25,
      etichettaLarghezzaMm: 40,
      etichettaAltezzaMm: 25,
      pagine: [[{ xMm: 0, yMm: 0 }]],
    };
    const dati = (x: Partial<EtichettaComposta>): DatiEtichettaPdf => ({
      ...PIENA,
      ...SOLA,
      ...x,
      formato: 'minima',
    });
    try {
      await expect(
        stampante.stampa(pdfFoglioEtichette(AZIENDA, dati(PIENA), foglio, ADESSO)),
      ).rejects.toThrow(TestoTagliato);
      const pdf = await stampante.stampa(
        pdfFoglioEtichette(AZIENDA, dati({ lotto: 'L 1' }), foglio, ADESSO),
      );
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    } finally {
      await stampante.chiudi();
    }
  }, 60_000);
});
