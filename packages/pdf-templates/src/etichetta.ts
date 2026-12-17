/**
 * PDF dell'etichetta UE di prodotto (F-304, formati di F-305, corsia B): etichetta con bordo
 * tratteggiato da ritagliare su foglio A4, con le note di controllo fuori dall'area
 * dell'etichetta. Misure e caratteri per formato in `FORMATI` (scelte di impaginazione;
 * altezza della x sopra 1,2 mm, o 0,9 mm sotto 80 cm²: art. 13 par. 2–3 Reg. UE 1169/2011).
 * Calcolo automatico da verificare: mai «conforme».
 * Codici GS1 (F-306) disegnati in SVG con bwip-js, che rifiuta da sé i dati non validi.
 * Fonti: docs/ricerche/F-304-etichetta-ue.md, docs/ricerche/F-305-formati-etichetta.md,
 * docs/ricerche/F-306-codici-gs1.md
 */
import bwipjs from 'bwip-js/node';
import { documentoPdf, escapa, type Intestazione } from './documento.js';

/** Codice da stampare: `valore` è il dato codificato, `testo` quello leggibile. */
export interface CodiceEtichettaPdf {
  tipo: 'ean13' | 'gs1_128' | 'digital_link';
  valore: string;
  testo: string;
}

const BCID = { ean13: 'ean13', gs1_128: 'gs1-128', digital_link: 'qrcode' } as const;

/**
 * SVG del codice; `null` se il generatore rifiuta i dati (non dovrebbe: sono già validati).
 * Il testo leggibile dell'EAN-13 e del GS1-128 lo disegna bwip-js sotto le barre; l'URI del
 * Digital Link si scrive in chiaro sotto il QR.
 */
export function svgCodice(c: CodiceEtichettaPdf): string | null {
  try {
    return bwipjs.toSVG({
      bcid: BCID[c.tipo],
      text: c.valore,
      ...(c.tipo === 'digital_link' ? { eclevel: 'M' } : { includetext: true, height: 12 }),
    });
  } catch {
    return null;
  }
}

export type FormatoEtichettaPdf =
  'completo' | 'retro' | 'piccola' | 'minima' | 'sfuso' | 'peso_variabile';

/** Larghezza e altezza minima in mm, corpo del carattere in pt, nome del formato. */
export const FORMATI: Readonly<
  Record<FormatoEtichettaPdf, { larghezza: number; altezza: number; pt: number; nome: string }>
> = {
  completo: { larghezza: 105, altezza: 148, pt: 8, nome: 'formato completo, 105 × 148 mm' },
  retro: { larghezza: 100, altezza: 70, pt: 7.5, nome: 'retro, 100 × 70 mm' },
  piccola: { larghezza: 70, altezza: 40, pt: 6.5, nome: 'confezione sotto 80 cm², 70 × 40 mm' },
  minima: { larghezza: 30, altezza: 30, pt: 6.5, nome: 'confezione sotto 10 cm², 30 × 30 mm' },
  sfuso: { larghezza: 148, altezza: 210, pt: 14, nome: 'cartello per prodotto sfuso, A5' },
  peso_variabile: { larghezza: 100, altezza: 100, pt: 8, nome: 'peso variabile, 100 × 100 mm' },
};

/** Avvertenze di controllo specifiche del formato (fuori dall'etichetta). */
const NOTE_FORMATO: Partial<Record<FormatoEtichettaPdf, string>> = {
  retro:
    'Denominazione e quantità netta vanno sul fronte, nello stesso campo visivo (Reg. UE 1169/2011, art. 13 par. 5).',
  minima:
    'Solo per confezioni con superficie maggiore sotto 10 cm²: l’elenco degli ingredienti va reso disponibile con altri mezzi o su richiesta (Reg. UE 1169/2011, art. 16 par. 2).',
  piccola: 'Solo per confezioni con superficie maggiore sotto 80 cm² (art. 13 par. 3).',
  sfuso:
    'Cartello per prodotti non preimballati (D.Lgs. 231/2017, art. 19): da tenere in vista vicino al prodotto.',
};

export interface DatiEtichettaPdf {
  formato?: FormatoEtichettaPdf;
  /** F-311: lingua e intestazioni ufficiali; assenti = italiano. */
  lingua?: string;
  intestazioni?: { ingredienti: string; nutrizione: string };
  /** `null` sul retro. */
  denominazione: string | null;
  ingredienti: { testo: string; evidenza: boolean }[];
  contiene?: string | null;
  prezzo?: { perKg: string; totale: string | null } | null;
  tracce: string | null;
  quantitaNetta: string | null;
  data: { dicitura: string; valore: string } | null;
  lotto: string | null;
  conservazione: string | null;
  istruzioniUso: string | null;
  operatore: string | null;
  /** F-335: sede dello stabilimento (D.Lgs. 145/2017) e marchio di identificazione. */
  stabilimento?: string | null;
  marchio?: { paese: string; numero: string } | null;
  origine: string | null;
  nutrizione: {
    riferimento: string;
    righe: { nome: string; valore: string; diCui: boolean }[];
  } | null;
  /** F-306: codice GS1 da stampare. */
  codice?: CodiceEtichettaPdf | null;
  /** Indicazioni mancanti, già in italiano, da elencare fuori dall'etichetta. */
  mancanze: string[];
  /**
   * F-308: impaginazione dell'azienda: ordine dei blocchi (quelli non elencati vanno in coda
   * nell'ordine standard) e corpo del carattere in % di quello del formato (mai sotto 100).
   */
  layout?: { ordine: readonly string[]; scala: number } | null;
}

/** Ordine standard dei blocchi (lo stesso di `BLOCCHI_ETICHETTA` in `@haccp/shared`). */
const ORDINE_STANDARD = [
  'denominazione',
  'ingredienti',
  'contiene',
  'tracce',
  'nutrizione',
  'quantitaNetta',
  'prezzo',
  'data',
  'conservazione',
  'istruzioniUso',
  'lotto',
  'origine',
  'operatore',
  'stabilimento',
  'marchio',
  'codice',
] as const;
type Blocco = (typeof ORDINE_STANDARD)[number];

const riga = (etichetta: string | null, valore: string | null | undefined) =>
  valore
    ? `<p>${etichetta ? `<span class="voce">${escapa(etichetta)}</span> ` : ''}${escapa(valore)}</p>`
    : '';

/** HTML dell'etichetta (riquadro e stili) e delle note di controllo, per il PDF singolo e il foglio. */
function htmlEtichetta(d: DatiEtichettaPdf) {
  const formato = d.formato ?? 'completo';
  const base = FORMATI[formato];
  // F-308: si può solo ingrandire (art. 13 par. 2–3 Reg. UE 1169/2011).
  const scala = Math.min(200, Math.max(100, d.layout?.scala ?? 100));
  const f = { ...base, pt: Math.round(base.pt * scala) / 100 };
  const ingredienti =
    d.ingredienti.length > 0
      ? `<p><span class="voce">${escapa(d.intestazioni?.ingredienti ?? 'Ingredienti:')}</span> ${d.ingredienti
          .map((s) => (s.evidenza ? `<strong>${escapa(s.testo)}</strong>` : escapa(s.testo)))
          .join('')}.</p>`
      : '';
  const nutrizione = d.nutrizione
    ? `<table class="nutr"><thead><tr><th colspan="2">${escapa(d.intestazioni?.nutrizione ?? `Dichiarazione nutrizionale per ${d.nutrizione.riferimento}`)}</th></tr></thead><tbody>${d.nutrizione.righe
        .map(
          (r) =>
            `<tr><td${r.diCui ? ' class="dicui"' : ''}>${escapa(r.nome)}</td><td>${escapa(r.valore)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  const data = d.data
    ? `<p><span class="voce">${escapa(d.data.dicitura)}</span> ${escapa(d.data.valore)}</p>`
    : '';
  const prezzo = d.prezzo
    ? `<p class="prezzo"><span class="voce">Prezzo al kg:</span> ${escapa(d.prezzo.perKg)}${
        d.prezzo.totale ? ` · <span class="voce">Prezzo:</span> ${escapa(d.prezzo.totale)}` : ''
      }</p>`
    : '';
  // «Contiene» in grassetto: è l'unica indicazione degli allergeni senza elenco (art. 21).
  const contiene = d.contiene ? `<p><strong>${escapa(d.contiene)}</strong></p>` : '';
  const mancanze =
    d.mancanze.length > 0
      ? `<p><strong>Da completare prima dell’uso:</strong> ${d.mancanze.map(escapa).join('; ')}.</p>`
      : '';
  const nota = NOTE_FORMATO[formato];
  const svg = d.codice ? svgCodice(d.codice) : null;
  // Larghezze di impaginazione, non requisiti GS1: la lettura va provata con uno scanner.
  const codice = d.codice
    ? svg
      ? `<div class="codice codice-${d.codice.tipo}">${svg}${
          d.codice.tipo === 'digital_link' ? `<p class="uri">${escapa(d.codice.testo)}</p>` : ''
        }</div>`
      : `<p><strong>Codice non generato:</strong> ${escapa(d.codice.testo)}</p>`
    : '';
  const blocchi: Record<Blocco, string> = {
    denominazione: d.denominazione ? `<h1>${escapa(d.denominazione)}</h1>` : '',
    ingredienti,
    contiene,
    tracce: riga(null, d.tracce),
    nutrizione,
    quantitaNetta: riga(null, d.quantitaNetta),
    prezzo,
    data,
    conservazione: riga(null, d.conservazione),
    istruzioniUso: riga(null, d.istruzioniUso),
    lotto: riga(null, d.lotto),
    origine: riga(!d.lingua || d.lingua === 'it' ? 'Origine:' : null, d.origine),
    operatore: riga(null, d.operatore),
    stabilimento: riga('Stabilimento:', d.stabilimento),
    marchio: d.marchio
      ? `<div class="marchio"><span>${escapa(d.marchio.paese)}</span><span>${escapa(d.marchio.numero)}</span><span>UE</span></div>`
      : '',
    codice,
  };
  const noti = new Set<string>(ORDINE_STANDARD);
  const ordine = [
    ...new Set([
      ...(d.layout?.ordine ?? []).filter((b): b is Blocco => noti.has(b)),
      ...ORDINE_STANDARD,
    ]),
  ];
  const stile = `
  .etichetta { width: ${String(f.larghezza)}mm; min-height: ${String(f.altezza)}mm; box-sizing: border-box; border: 0.3mm dashed #5c574f; padding: ${formato === 'minima' ? '1.5' : '3'}mm; font-family: Arial, sans-serif; font-size: ${String(f.pt)}pt; line-height: 1.25; color: #000; overflow-wrap: anywhere; }
  .etichetta h1 { font-size: ${String(Math.round(f.pt * 1.5))}pt; margin: 0 0 1.5mm; }
  .etichetta p { margin: 0 0 1mm; }
  .etichetta .voce { font-weight: bold; }
  .etichetta table.nutr { width: 100%; border-collapse: collapse; margin: 1mm 0; font-size: ${String(f.pt)}pt; }
  .etichetta table.nutr th, .etichetta table.nutr td { border: 0.2mm solid #000; padding: 0.4mm 0.8mm; text-align: left; }
  .etichetta table.nutr td.dicui { padding-left: 3mm; }
  .etichetta .marchio { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; box-sizing: border-box; height: 11mm; min-width: 17mm; margin: 0 0 1mm; padding: 0 3mm; border: 0.3mm solid #000; border-radius: 50%; font-size: 7pt; line-height: 1.1; white-space: nowrap; }
  .etichetta .codice { margin-top: 1.5mm; }
  .etichetta .codice svg { display: block; width: 100%; max-width: 45mm; height: auto; }
  .etichetta .codice-digital_link svg { width: 18mm; }
  .etichetta .codice .uri { font-size: 6pt; overflow-wrap: anywhere; }
  .controllo { margin-top: 6mm; font-size: 8pt; color: #5c574f; }`;
  const etichetta = `<div class="etichetta formato-${formato}" lang="${escapa(d.lingua ?? 'it')}">
${ordine.map((b) => blocchi[b]).join('\n')}
</div>`;
  const controllo = `<div class="controllo">
<p>Formato: ${escapa(f.nome)}.${nota ? ` ${escapa(nota)}` : ''}</p>
${d.codice ? '<p>Codice GS1: il GTIN è quello inserito dall’operatore; dimensioni e leggibilità del simbolo vanno provate con uno scanner sulla stampante in uso.</p>' : ''}
${d.marchio ? '<p>Marchio di identificazione (Reg. CE 853/2004, Allegato II, sezione I): paese e numero sono quelli inseriti dall’operatore; va apposto prima che il prodotto lasci lo stabilimento e deve restare leggibile.</p>' : ''}
<p>Calcolo automatico, da verificare: elenco degli ingredienti in ordine di peso dalla ricetta, allergeni dalle schede delle materie prime, valori nutrizionali calcolati e arrotondati. La responsabilità delle informazioni resta dell’operatore del settore alimentare.</p>
${mancanze}
</div>`;
  return { stile, etichetta, controllo };
}

export function pdfEtichetta(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiEtichettaPdf,
  generatoIl: Date,
) {
  const titolo = `Etichetta – ${d.denominazione ?? 'retro'}`;
  const h = htmlEtichetta(d);
  const corpo = `<style>${h.stile}\n</style>\n${h.etichetta}\n${h.controllo}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}

/** F-307: foglio o rotolo su cui ripetere l'etichetta (misure in mm, posizioni già calcolate). */
export interface FoglioEtichettePdf {
  paginaLarghezzaMm: number;
  paginaAltezzaMm: number;
  etichettaLarghezzaMm: number;
  etichettaAltezzaMm: number;
  /** Per ogni pagina, la posizione di ogni etichetta dal bordo sinistro e dall'alto. */
  pagine: { xMm: number; yMm: number }[][];
}

/**
 * F-307: le copie dell'etichetta sui posti del foglio o del rotolo, pagina grande quanto il
 * formato e senza intestazione né piè di pagina (stamperebbero sopra le etichette). Le misure e i
 * caratteri dell'etichetta sono quelli del suo formato: il riquadro riempie il posto, il testo non
 * si rimpicciolisce (l'api rifiuta i posti più piccoli del formato). Le note di controllo restano
 * nel PDF della singola etichetta.
 */
export function pdfFoglioEtichette(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiEtichettaPdf,
  foglio: FoglioEtichettePdf,
  generatoIl: Date,
) {
  const titolo = `Etichette – ${d.denominazione ?? 'retro'}`;
  const h = htmlEtichetta(d);
  const mm = (v: number) => `${String(v)}mm`;
  const pagine = foglio.pagine
    .map(
      (posti) =>
        `<section class="pagina">${posti
          .map(
            (p) =>
              `<div class="posto" style="left:${mm(p.xMm)};top:${mm(p.yMm)}">${h.etichetta}</div>`,
          )
          .join('')}</section>`,
    )
    .join('\n');
  const corpo = `<style>${h.stile}
  @page { size: ${mm(foglio.paginaLarghezzaMm)} ${mm(foglio.paginaAltezzaMm)}; margin: 0; }
  .pagina { position: relative; width: ${mm(foglio.paginaLarghezzaMm)}; height: ${mm(foglio.paginaAltezzaMm)}; overflow: hidden; break-after: page; }
  .pagina:last-child { break-after: auto; }
  .posto { position: absolute; width: ${mm(foglio.etichettaLarghezzaMm)}; height: ${mm(foglio.etichettaAltezzaMm)}; overflow: hidden; }
  .posto .etichetta { width: 100%; min-height: 0; height: 100%; border: none; }
</style>
${pagine}`;
  return {
    ...documentoPdf({
      intestazione: { ...intestazione, titolo },
      corpo,
      dati: { etichetta: d, foglio },
      generatoIl,
    }),
    senzaIntestazione: true,
  };
}
