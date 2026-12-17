/**
 * Modelli HTML dei PDF esportati (F-076): il worker li stampa con Chromium. Ogni documento ha
 * intestazione (logo, azienda, titolo), piè di pagina con data e ora di generazione, impronta
 * SHA-256 dei dati, numero di pagina e avvertenza (Q-022). Nessuna dicitura di certificazione.
 */
import { createHash } from 'node:crypto';
import { DISCLAIMER_EXPORT } from './disclaimer.js';

export { DISCLAIMER_EXPORT };

export function escapa(testo: string): string {
  return testo
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** JSON con le chiavi ordinate: stessa struttura ⇒ stessa impronta. */
export function jsonCanonico(valore: unknown): string {
  if (Array.isArray(valore)) return `[${valore.map(jsonCanonico).join(',')}]`;
  if (valore && typeof valore === 'object') {
    const voci = Object.entries(valore as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${voci.map(([k, v]) => `${JSON.stringify(k)}:${jsonCanonico(v)}`).join(',')}}`;
  }
  return JSON.stringify(valore);
}

/** Impronta SHA-256 dei dati del documento (stampata nel piè di pagina). */
export function improntaDati(dati: unknown): string {
  return createHash('sha256').update(jsonCanonico(dati)).digest('hex');
}

export interface Intestazione {
  azienda: string;
  sede?: string | null;
  titolo: string;
  /** Logo aziendale come data URL (`data:image/png;base64,…`). */
  logo?: string | null;
  /** F-171: riga di riferimenti dell'impresa e della sede (P.IVA, REA, SCIA), se compilati. */
  riferimenti?: string | null;
}

export interface DocumentoPdf {
  /** Pagina completa da stampare. */
  html: string;
  /** Modelli di intestazione e piè di pagina di Chromium (`pageNumber`, `totalPages`). */
  intestazione: string;
  piede: string;
  impronta: string;
  /**
   * F-210: la stessa pagina per lo schermo (anteprima prima di generare): stesso corpo, con
   * intestazione e piè di pagina (avvertenza compresa) in linea su un foglio A4. Niente script;
   * i dati sono già passati da `escapa`. Calcolata solo se serve.
   */
  anteprima: () => string;
  /** F-307: fogli di etichette, senza intestazione né piè di pagina (pagina tutta utile). */
  senzaIntestazione?: boolean;
  /**
   * F-336: selettore degli elementi con misure fisse il cui testo deve starci per intero: se
   * qualcosa uscirebbe dal riquadro il worker non produce il PDF.
   */
  nonTagliare?: string;
}

const STILE = `
  @page { size: A4; margin: 28mm 14mm 26mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: 'DejaVu Sans', Arial, Helvetica, sans-serif; font-size: 10pt; color: #1f1d1a; margin: 0; }
  h1 { font-size: 16pt; margin: 0 0 4mm; }
  h2 { font-size: 12pt; margin: 6mm 0 2mm; break-after: avoid; }
  p { margin: 0 0 2mm; line-height: 1.4; }
  table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; }
  th, td { border: 0.3mm solid #c9c3b8; padding: 1.5mm 2mm; text-align: left; vertical-align: top; }
  th { background: #f1ede6; }
  tr { break-inside: avoid; }
  .nota { color: #5c574f; font-size: 9pt; }
`;

/** Solo schermo: foglio A4 centrato, intestazione e piede in linea, stretto sullo smartphone. */
const STILE_ANTEPRIMA = `
  @media screen {
    html { background: #e7e3dc; }
    body { padding: 4mm 0; }
    .foglio { background: #fff; width: 210mm; max-width: 100%; margin: 0 auto; padding: 8mm 0; box-shadow: 0 0.5mm 2mm rgba(0, 0, 0, 0.2); overflow-x: auto; }
    .foglio-corpo { padding: 6mm 14mm; }
    @media (max-width: 600px) {
      body { padding: 0; }
      .foglio { padding: 4mm 0; box-shadow: none; }
      .foglio-corpo { padding: 4mm; }
      .foglio-testa > div, .foglio-piede > div { margin: 0 4mm !important; width: auto !important; }
    }
  }
`;

const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Impagina un documento: `corpo` è HTML già composto con `escapa` per i dati; `dati` sono i dati
 * da cui il corpo deriva (per l'impronta).
 */
export function documentoPdf(o: {
  intestazione: Intestazione;
  corpo: string;
  dati: unknown;
  generatoIl: Date;
  /** Pagina orizzontale (tabelle con molte colonne). */
  orizzontale?: boolean;
}): DocumentoPdf {
  const impronta = improntaDati(o.dati);
  const i = o.intestazione;
  const quando = o.generatoIl.toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const logo =
    i.logo && LOGO_DATA_URL.test(i.logo)
      ? `<img src="${i.logo}" alt="" style="height:12mm;max-width:40mm;object-fit:contain">`
      : '';
  // I modelli di Chromium non ereditano gli stili della pagina: tutto in linea, font piccolo.
  const intestazione = `<div style="width:100%;margin:0 14mm;font-size:8pt;font-family:Arial,sans-serif;color:#1f1d1a;display:flex;align-items:center;gap:4mm;border-bottom:0.3mm solid #c9c3b8;padding-bottom:2mm">${logo}<div style="flex:1"><div style="font-weight:bold">${escapa(i.azienda)}${i.sede ? ` · ${escapa(i.sede)}` : ''}</div>${i.riferimenti ? `<div style="font-size:7pt;color:#5c574f">${escapa(i.riferimenti)}</div>` : ''}<div>${escapa(i.titolo)}</div></div></div>`;
  const piede = (anteprima: boolean) =>
    `<div style="width:100%;margin:0 14mm;font-size:6.5pt;font-family:Arial,sans-serif;color:#5c574f;border-top:0.3mm solid #c9c3b8;padding-top:1.5mm"><div style="display:flex;justify-content:space-between;gap:4mm"><span>${anteprima ? 'Anteprima del' : 'Generato il'} ${escapa(quando)} · Impronta SHA-256 dei dati: ${impronta}</span>${anteprima ? '' : '<span style="white-space:nowrap">Pagina <span class="pageNumber"></span> di <span class="totalPages"></span></span>'}</div><div style="margin-top:1mm">${escapa(DISCLAIMER_EXPORT)}</div></div>`;
  const pagina = (stile: string, corpo: string) =>
    `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${escapa(i.titolo)}</title><style>${STILE}${o.orizzontale ? '@page { size: A4 landscape; }' : ''}${stile}</style></head><body>${corpo}</body></html>`;
  return {
    html: pagina('', o.corpo),
    intestazione,
    piede: piede(false),
    impronta,
    anteprima: () =>
      pagina(
        STILE_ANTEPRIMA,
        `<div class="foglio"><div class="foglio-testa">${intestazione}</div><div class="foglio-corpo">${o.corpo}</div><div class="foglio-piede">${piede(true)}</div></div>`,
      ),
  };
}
/** Documento di prova dell'infrastruttura (F-076): verifica intestazione, piede e più pagine. */
export function pdfDiProva(intestazione: Omit<Intestazione, 'titolo'>, generatoIl: Date) {
  const righe = Array.from({ length: 60 }, (_, n) => n + 1);
  const dati = { tipo: 'prova', righe };
  const corpo = `<h1>Esportazione di prova</h1>
<p>Questo documento verifica che l’esportazione in PDF funzioni: intestazione, numerazione delle pagine e piè di pagina con l’impronta dei dati.</p>
<table><thead><tr><th>Riga</th><th>Descrizione</th></tr></thead><tbody>
${righe.map((n) => `<tr><td>${String(n)}</td><td>Riga di prova ${String(n)}</td></tr>`).join('\n')}
</tbody></table>`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo: 'Esportazione di prova' },
    corpo,
    dati,
    generatoIl,
  });
}
