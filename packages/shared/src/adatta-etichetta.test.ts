/** F-336: l'etichetta prende le misure del supporto senza scendere sotto il carattere minimo. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  adattaEtichetta,
  corpoMinimoPt,
  CORPO_FORMATO_ETICHETTA,
  righeDiTesto,
} from './adatta-etichetta.js';
import type { EtichettaComposta } from './etichetta.js';
import { etichettaNelPosto } from './stampe-etichetta.js';

const VUOTA: EtichettaComposta = {
  formato: 'su_misura',
  mercato: 'ue',
  lingua: 'it',
  intestazioni: { ingredienti: 'Ingredienti:', nutrizione: 'Dichiarazione nutrizionale per 100 g' },
  denominazione: null,
  ingredienti: [],
  contiene: null,
  tracce: null,
  quantitaNetta: null,
  prezzo: null,
  data: null,
  lotto: null,
  conservazione: null,
  istruzioniUso: null,
  operatore: null,
  stabilimento: null,
  marchio: null,
  origine: null,
  importatore: null,
  produzione: null,
  origineIngredienti: null,
  nutrizione: null,
  codice: null,
  mancanze: [],
};
const nutrizione = {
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
};
const PANE: EtichettaComposta = {
  ...VUOTA,
  denominazione: 'Pane con semi',
  ingredienti: [
    { testo: 'Farina di ', evidenza: false },
    { testo: 'frumento', evidenza: true },
    { testo: ', acqua, semi di ', evidenza: false },
    { testo: 'sesamo', evidenza: true },
    { testo: ', sale, lievito', evidenza: false },
  ],
  quantitaNetta: '500 g',
  data: { dicitura: 'Da consumarsi preferibilmente entro il', valore: '09/01/2027' },
  lotto: 'L P1',
  operatore: 'Forno Esempio, via dei Mulini 12, Città di Esempio',
  nutrizione,
};
const misure = (larghezzaMm: number, altezzaMm: number) => ({ larghezzaMm, altezzaMm });

describe('F-336: carattere minimo', () => {
  it('1,2 mm di altezza della x; 0,9 mm sotto 80 cm² (art. 13 par. 2 e 3)', () => {
    const altezzaX = (pt: number) => (pt * 25.4 * 1062) / (72 * 2048);
    expect(corpoMinimoPt(false)).toBe(6.6);
    expect(corpoMinimoPt(true)).toBe(5);
    expect(altezzaX(corpoMinimoPt(false))).toBeGreaterThanOrEqual(1.2);
    expect(altezzaX(corpoMinimoPt(true))).toBeGreaterThanOrEqual(0.9);
    expect(altezzaX(corpoMinimoPt(false) - 0.1)).toBeLessThan(1.2);
  });
});

describe('F-336: righe di testo', () => {
  const t = (testo: string, grassetto = false) => [{ testo, grassetto }];
  it('a capo tra le parole e dentro quelle troppo lunghe; il grassetto è più largo', () => {
    expect(righeDiTesto(t('Pane'), 50, 8)).toBe(1);
    expect(righeDiTesto(t('Pane con semi di sesamo e di girasole'), 25, 8)).toBe(3);
    expect(righeDiTesto(t('x'.repeat(60)), 20, 8)).toBeGreaterThan(3);
    const lungo = 'Farina di grano tenero, acqua, semi, sale, lievito di birra '.repeat(4);
    expect(righeDiTesto(t(lungo, true), 60, 8)).toBeGreaterThanOrEqual(
      righeDiTesto(t(lungo), 60, 8),
    );
  });

  it('un carattere più grande non occupa mai meno righe', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 200 }),
        fc.integer({ min: 15, max: 150 }),
        fc.integer({ min: 50, max: 200 }),
        (testo, largo, decimi) => {
          expect(righeDiTesto(t(testo), largo, (decimi + 10) / 10)).toBeGreaterThanOrEqual(
            righeDiTesto(t(testo), largo, decimi / 10),
          );
        },
      ),
    );
  });
});

describe('F-336: adattamento alle misure', () => {
  it('con molto spazio resta il corpo del formato, con poco si riduce fino al minimo', () => {
    const largo = adattaEtichetta(PANE, misure(100, 150));
    expect(largo).toMatchObject({
      entra: true,
      adattamento: { pt: CORPO_FORMATO_ETICHETTA.su_misura, nutrizioneInRiga: false, margineMm: 3 },
    });
    const medio = adattaEtichetta(PANE, misure(70, 70));
    expect(medio.entra).toBe(true);
    if (!medio.entra) return;
    expect(medio.adattamento.pt).toBeLessThan(CORPO_FORMATO_ETICHETTA.su_misura);
    expect(medio.adattamento.pt).toBeGreaterThanOrEqual(corpoMinimoPt(false));
  });

  it('se non basta dice che cosa resta fuori, nell’ordine dell’azienda', () => {
    const esito = adattaEtichetta(PANE, misure(50, 25));
    expect(esito).toMatchObject({ entra: false, ptMinimo: 6.6 });
    if (esito.entra) return;
    expect(esito.blocchi).toContain('operatore');
    expect(esito.blocchi).not.toContain('denominazione');
    // L'azienda mette prima il lotto: è la denominazione a restare fuori.
    const altro = adattaEtichetta(PANE, misure(50, 12), { ordine: ['lotto', 'operatore'] });
    expect(altro.entra ? [] : altro.blocchi).toContain('denominazione');
  });

  it('la confezione sotto 80 cm² ammette un carattere più piccolo', () => {
    const m = misure(58, 40);
    expect(adattaEtichetta(PANE, m).entra).toBe(false);
    const esito = adattaEtichetta(PANE, m, { confezionePiccola: true });
    expect(esito.entra).toBe(true);
    if (esito.entra) expect(esito.adattamento.pt).toBeLessThan(6.6);
  });

  it('nutrizione in riga solo se la tabella non ci sta (art. 34 par. 2)', () => {
    const sola: EtichettaComposta = { ...VUOTA, formato: 'nutrizione', nutrizione };
    expect(adattaEtichetta(sola, misure(60, 60))).toMatchObject({
      adattamento: { nutrizioneInRiga: false },
    });
    expect(adattaEtichetta(sola, misure(50, 25))).toMatchObject({
      entra: true,
      adattamento: { nutrizioneInRiga: true },
    });
  });

  it('i formati a misura fissa non si rimpiccioliscono', () => {
    const fisso: EtichettaComposta = { ...PANE, formato: 'piccola' };
    expect(adattaEtichetta(fisso, misure(70, 40)).entra).toBe(false);
    expect(adattaEtichetta({ ...fisso, nutrizione: null }, misure(70, 40))).toMatchObject({
      entra: true,
      adattamento: { pt: CORPO_FORMATO_ETICHETTA.piccola },
    });
  });

  it('il posto del foglio: prima il riquadro del formato, poi il testo', () => {
    const posto = (l: number, a: number) => ({ etichettaLarghezzaMm: l, etichettaAltezzaMm: a });
    expect(etichettaNelPosto({ ...PANE, formato: 'completo' }, posto(62, 29))).toBeNull();
    expect(etichettaNelPosto({ ...PANE, formato: 'completo' }, posto(105, 148.5))?.entra).toBe(
      true,
    );
    const data: EtichettaComposta = {
      ...VUOTA,
      formato: 'lotto_data',
      data: PANE.data,
      lotto: 'L 1',
    };
    expect(etichettaNelPosto(data, posto(62, 29))?.entra).toBe(true);
    expect(etichettaNelPosto(PANE, posto(62, 29))?.entra).toBe(false);
  });
});
