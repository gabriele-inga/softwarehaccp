/**
 * F-336: l'etichetta entra nel supporto? Stima l'altezza del testo con le larghezze dei caratteri
 * di Arial e sceglie il corpo più grande che ci sta, senza scendere sotto il minimo di legge; se
 * non basta dice quali indicazioni restano fuori, così la stampa si rifiuta invece di tagliarle.
 *
 * Minimo: altezza della x di 1,2 mm, o 0,9 mm se la superficie maggiore della confezione è sotto
 * 80 cm² (Reg. UE 1169/2011 art. 13 par. 2–3). La dichiarazione nutrizionale è una tabella; va in
 * riga solo se la tabella non ci sta (art. 34 par. 2).
 * La stima arrotonda sempre per eccesso; il worker la ricontrolla sul documento vero.
 * Fonte: docs/ricerche/F-335-modelli-etichetta.md
 */
import type { EtichettaComposta, FormatoEtichetta } from './etichetta.js';
import { ordineDiStampa, scalaValida, type BloccoEtichetta } from './layout-etichetta.js';

/** Larghezze di Arial in millesimi di corpo (metriche pubbliche del carattere), dal codice 32. */
const NORMALE = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const GRASSETTO = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
/** Carattere fuori dall'alfabeto latino di base: largo quanto il corpo, per eccesso. */
const LARGO = 1000;
/** Segni comuni nelle etichette fuori dai 95 caratteri di base. */
const ALTRI: Readonly<Record<string, number>> = {
  '’': 278,
  '‘': 278,
  '“': 500,
  '”': 500,
  '«': 556,
  '»': 556,
  '–': 556,
  '—': 1000,
  '·': 333,
  '°': 400,
  '€': 556,
  '×': 584,
  '≤': 549,
  '≥': 549,
  ß: 611,
  æ: 889,
  œ: 944,
};

const MM_PER_PT = 25.4 / 72;
/** Altezza della x di Arial rispetto al corpo (1062/2048). */
const ALTEZZA_X = 1062 / 2048;
const INTERLINEA = 1.25;
/** Margine sulla larghezza: assorbe gli arrotondamenti del motore di stampa. */
const MARGINE_STIMA = 0.98;

const perEccesso = (x: number) => Math.ceil(x * 10 - 1e-9) / 10;

/** Corpo minimo in pt per l'altezza della x dell'art. 13, arrotondato per eccesso al decimo. */
export const corpoMinimoPt = (confezionePiccola: boolean): number =>
  perEccesso((confezionePiccola ? 0.9 : 1.2) / (ALTEZZA_X * MM_PER_PT));

interface Tratto {
  testo: string;
  grassetto: boolean;
}

function larghezzaCarattere(c: string, grassetto: boolean): number {
  const noto = ALTRI[c];
  if (noto !== undefined) return noto;
  // Lettera accentata: larga quanto quella senza accento.
  const base = c.normalize('NFD').charCodeAt(0);
  return (grassetto ? GRASSETTO : NORMALE)[base - 32] ?? LARGO;
}

/** Righe occupate dal testo in `largaMm`, a capo tra le parole (o dentro quelle troppo lunghe). */
export function righeDiTesto(tratti: readonly Tratto[], largaMm: number, pt: number): number {
  const disponibile = ((largaMm * MARGINE_STIMA) / (pt * MM_PER_PT)) * 1000;
  let righe = 1;
  let riga = 0;
  let parola: number[] = [];
  let spazio = 0;
  const chiudi = () => {
    if (parola.length === 0) return;
    const lunga = parola.reduce((a, b) => a + b, 0);
    if (riga > 0 && riga + spazio + lunga <= disponibile) riga += spazio + lunga;
    else {
      if (riga > 0) righe += 1;
      riga = 0;
      for (const l of parola) {
        if (riga > 0 && riga + l > disponibile) {
          righe += 1;
          riga = 0;
        }
        riga += l;
      }
    }
    parola = [];
    spazio = 0;
  };
  for (const t of tratti)
    for (const c of t.testo) {
      if (/\s/.test(c)) {
        chiudi();
        spazio = larghezzaCarattere(' ', t.grassetto);
      } else parola.push(larghezzaCarattere(c, t.grassetto));
    }
  chiudi();
  return righe;
}

/** Formati che prendono le misure del supporto invece di averne di proprie (F-336). */
export const FORMATI_ADATTABILI = [
  'lotto_data',
  'ingredienti',
  'nutrizione',
  'su_misura',
] as const satisfies readonly FormatoEtichetta[];
export const formatoAdattabile = (f: FormatoEtichetta): boolean =>
  (FORMATI_ADATTABILI as readonly FormatoEtichetta[]).includes(f);

/**
 * Corpo di partenza in pt per formato: scelta di impaginazione, la stessa dei modelli PDF
 * (`packages/pdf-templates/src/etichetta.ts`, controllata da un test del worker).
 */
export const CORPO_FORMATO_ETICHETTA: Readonly<Record<FormatoEtichetta, number>> = {
  completo: 8,
  retro: 7.5,
  piccola: 6.5,
  minima: 6.5,
  sfuso: 14,
  peso_variabile: 8,
  lotto_data: 10,
  ingredienti: 8,
  nutrizione: 8,
  su_misura: 9,
};

/** Limiti tecnici delle misure scritte a mano (il PDF singolo sta su un foglio A4). */
export const LIMITI_MISURE_ETICHETTA = {
  minMm: 15,
  larghezzaMaxMm: 180,
  altezzaMaxMm: 200,
} as const;

/** Misure dei blocchi nel modello PDF, in mm (le stesse dello stile in `pdf-templates`). */
export const MISURE_BLOCCHI_ETICHETTA = {
  /** Sotto questo lato il margine interno dell'etichetta è quello stretto. */
  latoStretto: 50,
  margine: 3,
  margineStretto: 1.5,
  spazioTitolo: 1.5,
  spazio: 1,
  /** Cella della tabella: spazio interno sopra e sotto, ai lati, bordo. */
  cellaV: 0.4,
  cellaO: 0.8,
  bordo: 0.2,
  rientro: 3,
  /** Quota della prima colonna della tabella. */
  colonna: 0.6,
  marchio: 11,
  /** Codici a barre: larghezza massima e altezza in proporzione alla larghezza. */
  codiceLargo: 45,
  ean13: 0.42,
  gs1_128: 0.33,
  qr: 18,
  spazioCodice: 1.5,
  uriPt: 6,
} as const;
const M = MISURE_BLOCCHI_ETICHETTA;

export interface MisureEtichetta {
  larghezzaMm: number;
  altezzaMm: number;
}
export interface Adattamento extends MisureEtichetta {
  margineMm: number;
  pt: number;
  titoloPt: number;
  /** Dichiarazione nutrizionale in riga: la tabella non ci sta (art. 34 par. 2). */
  nutrizioneInRiga: boolean;
}
export type EsitoAdattamento =
  | { entra: true; adattamento: Adattamento }
  /** `blocchi`: le indicazioni che restano fuori con il carattere minimo, nell'ordine di stampa. */
  | { entra: false; blocchi: BloccoEtichetta[]; ptMinimo: number };

const solo = (testo: string | null, grassetto = false): Tratto[] =>
  testo ? [{ testo, grassetto }] : [];

/** Valori nutrizionali in riga, come li stampa il modello PDF. */
export function nutrizioneInRiga(n: NonNullable<EtichettaComposta['nutrizione']>): string {
  return `${n.righe.map((r) => `${r.nome} ${r.valore}`).join('; ')}.`;
}

/** Altezza in mm di ogni blocco pieno con il corpo `pt`. */
function altezze(
  e: EtichettaComposta,
  ordine: readonly BloccoEtichetta[],
  largaMm: number,
  pt: number,
  titoloPt: number,
  inRiga: boolean,
): { blocco: BloccoEtichetta; mm: number }[] {
  const riga = (corpo: number) => corpo * INTERLINEA * MM_PER_PT;
  const paragrafo = (tratti: Tratto[], spazio: number = M.spazio, corpo = pt) =>
    tratti.length === 0 ? 0 : righeDiTesto(tratti, largaMm, corpo) * riga(corpo) + spazio;
  /** F-337: indicazione con la voce in grassetto. */
  const conVoce = (v: { voce: string; testo: string } | null) =>
    v
      ? paragrafo([
          { testo: `${v.voce} `, grassetto: true },
          { testo: v.testo, grassetto: false },
        ])
      : 0;
  const tabella = (n: NonNullable<EtichettaComposta['nutrizione']>) => {
    const cella = (testo: string, quota: number, rientro: number, grassetto = false) =>
      righeDiTesto(
        [{ testo, grassetto }],
        Math.max(1, largaMm * quota - rientro - M.cellaO - 2 * M.bordo),
        pt,
      ) *
        riga(pt) +
      2 * M.cellaV +
      M.bordo;
    return (
      2 * M.spazio +
      M.bordo +
      cella(e.intestazioni.nutrizione, 1, M.cellaO, true) +
      n.righe.reduce(
        (t, r) =>
          t +
          Math.max(
            cella(r.nome, M.colonna, r.diCui ? M.rientro : M.cellaO),
            cella(r.valore, 1 - M.colonna, M.cellaO),
          ),
        0,
      )
    );
  };
  const mm: Record<BloccoEtichetta, number> = {
    denominazione: paragrafo(solo(e.denominazione, true), M.spazioTitolo, titoloPt),
    ingredienti:
      e.ingredienti.length === 0
        ? 0
        : paragrafo([
            { testo: `${e.intestazioni.ingredienti} `, grassetto: true },
            ...e.ingredienti.map((s) => ({ testo: s.testo, grassetto: s.evidenza })),
            { testo: '.', grassetto: false },
          ]),
    contiene: paragrafo(solo(e.contiene, true)),
    tracce: paragrafo(solo(e.tracce)),
    nutrizione: !e.nutrizione
      ? 0
      : inRiga
        ? paragrafo([
            { testo: `${e.intestazioni.nutrizione}: `, grassetto: true },
            { testo: nutrizioneInRiga(e.nutrizione), grassetto: false },
          ])
        : tabella(e.nutrizione),
    quantitaNetta: paragrafo(solo(e.quantitaNetta)),
    prezzo: !e.prezzo
      ? 0
      : paragrafo(
          solo(
            `Prezzo al kg: ${e.prezzo.perKg}${e.prezzo.totale ? ` · Prezzo: ${e.prezzo.totale}` : ''}`,
            true,
          ),
        ),
    data: !e.data
      ? 0
      : paragrafo([
          { testo: `${e.data.dicitura} `, grassetto: true },
          { testo: e.data.valore, grassetto: false },
        ]),
    conservazione: paragrafo(solo(e.conservazione)),
    istruzioniUso: paragrafo(solo(e.istruzioniUso)),
    lotto: paragrafo(solo(e.lotto)),
    origine:
      conVoce(e.produzione) +
      paragrafo(
        !e.origine
          ? []
          : [
              { testo: e.lingua === 'it' ? 'Origine: ' : '', grassetto: true },
              { testo: e.origine, grassetto: false },
            ],
      ) +
      conVoce(e.origineIngredienti),
    operatore: paragrafo(solo(e.operatore)) + conVoce(e.importatore),
    stabilimento: paragrafo(
      !e.stabilimento
        ? []
        : [
            { testo: 'Stabilimento: ', grassetto: true },
            { testo: e.stabilimento, grassetto: false },
          ],
    ),
    marchio: e.marchio ? M.marchio + M.spazio : 0,
    codice: !e.codice
      ? 0
      : e.codice.tipo === 'digital_link'
        ? M.spazioCodice + M.qr + paragrafo(solo(e.codice.testo), M.spazio, M.uriPt)
        : M.spazioCodice + Math.min(largaMm, M.codiceLargo) * M[e.codice.tipo],
  };
  return ordine.map((blocco) => ({ blocco, mm: mm[blocco] })).filter((x) => x.mm > 0);
}

/**
 * Prova a mettere l'etichetta in un riquadro. I formati adattabili riducono il carattere fino al
 * minimo; gli altri hanno corpo fisso (quello del formato, ingrandito dall'impaginazione).
 */
export function adattaEtichetta(
  e: EtichettaComposta,
  misure: MisureEtichetta,
  o: {
    ordine?: readonly string[] | null;
    scala?: number | null;
    /** Superficie maggiore della confezione sotto 80 cm²: vale il minimo di 0,9 mm. */
    confezionePiccola?: boolean;
  } = {},
): EsitoAdattamento {
  const adattabile = formatoAdattabile(e.formato);
  const ordine = ordineDiStampa(o.ordine ?? null, e.mercato);
  const massimo = perEccesso((CORPO_FORMATO_ETICHETTA[e.formato] * scalaValida(o.scala)) / 100);
  const minimo = adattabile ? corpoMinimoPt(o.confezionePiccola ?? false) : massimo;
  const margineMm = adattabile
    ? Math.min(misure.larghezzaMm, misure.altezzaMm) < M.latoStretto
      ? M.margineStretto
      : M.margine
    : e.formato === 'minima'
      ? M.margineStretto
      : M.margine;
  const larga = misure.larghezzaMm - 2 * margineMm;
  const alta = misure.altezzaMm - 2 * margineMm;
  const titolo = (pt: number) => (adattabile ? perEccesso(pt * 1.25) : Math.round(pt * 1.5));
  const prova = (pt: number, inRiga: boolean) => altezze(e, ordine, larga, pt, titolo(pt), inRiga);
  const somma = (b: { mm: number }[]) => b.reduce((t, x) => t + x.mm, 0);
  const forme = e.nutrizione && adattabile ? [false, true] : [false];
  if (larga > 0 && alta > 0)
    for (const inRiga of forme)
      for (let d = Math.round(massimo * 10); d >= Math.round(minimo * 10); d -= 1) {
        const pt = d / 10;
        if (somma(prova(pt, inRiga)) <= alta)
          return {
            entra: true,
            adattamento: {
              larghezzaMm: misure.larghezzaMm,
              altezzaMm: misure.altezzaMm,
              margineMm,
              pt,
              titoloPt: titolo(pt),
              nutrizioneInRiga: inRiga,
            },
          };
      }
  let usati = 0;
  const fuori: BloccoEtichetta[] = [];
  for (const b of prova(minimo, forme.length > 1)) {
    usati += b.mm;
    if (usati > alta) fuori.push(b.blocco);
  }
  return { entra: false, blocchi: fuori, ptMinimo: minimo };
}
