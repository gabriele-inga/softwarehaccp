/**
 * F-226: planimetrie dei locali con attrezzature, punti di controllo, note e frecce di flusso,
 * disegnate in SVG sopra l'immagine della pianta (stesse coordinate dell'app: larghezza 1000,
 * altezza 1000 × proporzione). Usate nel manuale HACCP compilato (F-174) e nel pacchetto
 * ispezione (F-079).
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export type TipoFlussoPdf =
  'materie_prime' | 'prodotti' | 'rifiuti' | 'sporco' | 'pulito' | 'personale' | 'altro';

export interface PlanimetriaPdf {
  locale: string;
  /** Immagine come data URL (`data:image/png;base64,…`); `null`: foglio bianco. */
  immagine: string | null;
  proporzione: number;
  marcatori: {
    tipo: 'attrezzatura' | 'punto' | 'nota';
    etichetta: string;
    x: number;
    y: number;
    inattivo: boolean;
  }[];
  flussi: {
    tipo: TipoFlussoPdf;
    /** Colore della freccia (`#rrggbb`). */
    colore: string;
    etichetta: string | null;
    punti: { x: number; y: number }[];
  }[];
  note: string | null;
}

export const ETICHETTE_FLUSSO_PDF: Readonly<Record<TipoFlussoPdf, string>> = {
  materie_prime: 'Materie prime',
  prodotti: 'Prodotti',
  rifiuti: 'Rifiuti',
  sporco: 'Sporco',
  pulito: 'Pulito',
  personale: 'Personale',
  altro: 'Altro',
};

const ETICHETTE_MARCATORE = {
  attrezzatura: 'Attrezzatura',
  punto: 'Punto di controllo',
  nota: 'Nota',
};
const IMMAGINE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const COLORE = /^#[0-9a-f]{6}$/i;

const n = (v: number) => v.toFixed(1);

/** SVG della planimetria (marcatori numerati: la legenda è nella tabella sotto). */
export function svgPlanimetria(p: PlanimetriaPdf): string {
  const w = 1000;
  const h = Math.round(1000 * p.proporzione);
  const colori = [...new Set(p.flussi.map((f) => (COLORE.test(f.colore) ? f.colore : '#374151')))];
  const punta = (c: string) => `punta-${c.slice(1)}`;
  const defs = colori
    .map(
      (c) =>
        `<marker id="${punta(c)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`,
    )
    .join('');
  const sfondo =
    p.immagine && IMMAGINE.test(p.immagine)
      ? `<image href="${p.immagine}" x="0" y="0" width="${String(w)}" height="${String(h)}" preserveAspectRatio="none"/>`
      : `<rect x="0" y="0" width="${String(w)}" height="${String(h)}" fill="#ffffff" stroke="#c9c3b8"/>`;
  const flussi = p.flussi
    .map((f) => {
      const c = COLORE.test(f.colore) ? f.colore : '#374151';
      const punti = f.punti.map((q) => `${n(q.x * w)},${n(q.y * h)}`).join(' ');
      return `<polyline points="${punti}" fill="none" stroke="${c}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#${punta(c)})"/>`;
    })
    .join('');
  const marcatori = p.marcatori
    .map((m, i) => {
      const x = n(m.x * w);
      const y = n(m.y * h);
      const fill =
        m.tipo === 'attrezzatura' ? '#1f2937' : m.tipo === 'punto' ? '#b45309' : '#ffffff';
      const testo = m.tipo === 'nota' ? '#1f2937' : '#ffffff';
      return `<g><circle cx="${x}" cy="${y}" r="16" fill="${fill}" stroke="#1f2937" stroke-width="3"${m.inattivo ? ' stroke-dasharray="4 3"' : ''}/><text x="${x}" y="${y}" dy="6" text-anchor="middle" font-size="17" font-weight="bold" fill="${testo}" font-family="Arial, sans-serif">${String(i + 1)}</text></g>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(w)} ${String(h)}" style="width:100%;height:auto;border:0.3mm solid #c9c3b8"><defs>${defs}</defs>${sfondo}${flussi}${marcatori}</svg>`;
}

/** HTML delle planimetrie (una per pagina) con legenda di marcatori e flussi. */
export function htmlPlanimetrie(
  planimetrie: readonly PlanimetriaPdf[],
  titolo: 'h2' | 'h3' = 'h2',
): string {
  return planimetrie
    .map((p, indice) => {
      const marcatori = p.marcatori.length
        ? `<table><thead><tr><th style="width:8%">N.</th><th style="width:28%">Tipo</th><th>Descrizione</th></tr></thead><tbody>${p.marcatori
            .map(
              (m, i) =>
                `<tr><td>${String(i + 1)}</td><td>${escapa(ETICHETTE_MARCATORE[m.tipo])}</td><td>${escapa(m.etichetta)}${m.inattivo ? ' <span class="nota">(non più attivo)</span>' : ''}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : '';
      const flussi = p.flussi.length
        ? `<table><thead><tr><th style="width:8%">Colore</th><th style="width:28%">Flusso</th><th>Descrizione</th></tr></thead><tbody>${p.flussi
            .map(
              (f) =>
                `<tr><td><span style="display:inline-block;width:8mm;height:2mm;background:${COLORE.test(f.colore) ? f.colore : '#374151'}"></span></td><td>${escapa(ETICHETTE_FLUSSO_PDF[f.tipo])}</td><td>${escapa(f.etichetta ?? '')}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : '';
      return `<section${indice > 0 ? ' style="break-before:page"' : ''}><${titolo}>${escapa(p.locale)}</${titolo}>
<div style="break-inside:avoid">${svgPlanimetria(p)}</div>
<p class="nota">Cerchi numerati: scuri = attrezzature, arancio = punti di controllo, bianchi = note; frecce dal punto di partenza alla punta.</p>
${marcatori}${flussi}${p.note ? `<p>${escapa(p.note).replaceAll('\n', '<br>')}</p>` : ''}</section>`;
    })
    .join('\n');
}

/** PDF con le sole planimetrie della sede (pacchetto ispezione). */
export function pdfPlanimetrie(
  intestazione: Omit<Intestazione, 'titolo'>,
  planimetrie: readonly PlanimetriaPdf[],
  generatoIl: Date,
) {
  const titolo = 'Planimetrie dei locali';
  return documentoPdf({
    intestazione: { ...intestazione, titolo },
    corpo: `<h1>${titolo}</h1>\n${htmlPlanimetrie(planimetrie)}`,
    dati: { planimetrie },
    generatoIl,
  });
}
