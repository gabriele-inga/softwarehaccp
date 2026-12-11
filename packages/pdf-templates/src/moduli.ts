/**
 * Moduli da modelli di documento (F-165 vuoti da compilare a mano, F-166 compilati) e fogli
 * vuoti dei registri (F-165). Solo i campi configurati: nessun valore precompilato.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';
import { htmlPlanimetrie, type PlanimetriaPdf } from './planimetrie.js';

export interface CampoModuloPdf {
  id: string;
  etichetta: string;
  tipo: 'testo' | 'testo_lungo' | 'data' | 'numero' | 'si_no' | 'scelta' | 'tabella';
  obbligatorio: boolean;
  opzioni?: string[] | undefined;
  colonne?: string[] | undefined;
}

export interface DatiModuloPdf {
  titolo: string;
  descrizione: string | null;
  sezioni: { titolo: string; testo?: string | null | undefined; campi: CampoModuloPdf[] }[];
  /** `null`: modulo vuoto da compilare a mano. */
  valori: Record<string, unknown> | null;
  compilatoDa?: string | null;
  compilatoIl?: string | null;
  /** F-226: planimetrie dei locali della sede (manuale HACCP compilato), in appendice. */
  planimetrie?: PlanimetriaPdf[] | undefined;
}

/** Righe vuote di una tabella da compilare a mano. */
const RIGHE_TABELLA_VUOTA = 8;

const STILE_MODULO = `<style>
  .riga { border-bottom: 0.3mm solid #8a8378; height: 8mm; }
  .campo { margin: 0 0 4mm; break-inside: avoid; }
  .etichetta { font-weight: bold; margin-bottom: 1mm; }
  .valore { white-space: pre-line; min-height: 6mm; }
  .scelta { margin-right: 6mm; }
  td.vuota { height: 8mm; }
</style>`;

const data = (iso: string) => iso.split('-').reverse().join('/');
const paragrafi = (t: string | null | undefined) =>
  (t ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapa(p).replaceAll('\n', '<br>')}</p>`)
    .join('\n');

function vuoto(c: CampoModuloPdf): string {
  switch (c.tipo) {
    case 'testo_lungo':
      return '<div class="riga"></div>'.repeat(4);
    case 'data':
      return '<div>____ / ____ / ________</div>';
    case 'si_no':
      return '<div><span class="scelta">☐ Sì</span><span class="scelta">☐ No</span></div>';
    case 'scelta':
      return `<div>${(c.opzioni ?? []).map((o) => `<span class="scelta">☐ ${escapa(o)}</span>`).join(' ')}</div>`;
    case 'tabella': {
      const colonne = c.colonne ?? [];
      const riga = `<tr>${colonne.map(() => '<td class="vuota"></td>').join('')}</tr>`;
      return `<table><thead><tr>${colonne.map((x) => `<th>${escapa(x)}</th>`).join('')}</tr></thead><tbody>${riga.repeat(RIGHE_TABELLA_VUOTA)}</tbody></table>`;
    }
    default:
      return '<div class="riga"></div>';
  }
}

function compilato(c: CampoModuloPdf, v: unknown): string {
  if (v === undefined || v === null || v === '') return '<div class="valore">—</div>';
  switch (c.tipo) {
    case 'si_no':
      return `<div class="valore">${v === true ? 'Sì' : 'No'}</div>`;
    case 'data':
      return `<div class="valore">${escapa(data(String(v)))}</div>`;
    case 'numero':
      return `<div class="valore">${escapa(String(v).replace('.', ','))}</div>`;
    case 'tabella': {
      const colonne = c.colonne ?? [];
      const righe = Array.isArray(v) ? (v as unknown[][]) : [];
      return `<table><thead><tr>${colonne.map((x) => `<th>${escapa(x)}</th>`).join('')}</tr></thead><tbody>${righe
        .map(
          (r) =>
            `<tr>${colonne.map((_, i) => `<td>${escapa(String(r[i] ?? ''))}</td>`).join('')}</tr>`,
        )
        .join('')}</tbody></table>`;
    }
    default:
      return `<div class="valore">${escapa(String(v as string))}</div>`;
  }
}

export function pdfModulo(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiModuloPdf,
  generatoIl: Date,
) {
  const sezioni = d.sezioni
    .map(
      (s) => `<h2>${escapa(s.titolo)}</h2>
${paragrafi(s.testo)}
${s.campi
  .map(
    (c) =>
      `<div class="campo"><div class="etichetta">${escapa(c.etichetta)}${c.obbligatorio && !d.valori ? ' *' : ''}</div>${
        d.valori ? compilato(c, d.valori[c.id]) : vuoto(c)
      }</div>`,
  )
  .join('\n')}`,
    )
    .join('\n');
  const firma = d.valori
    ? `<p class="nota">Compilato${d.compilatoDa ? ` da ${escapa(d.compilatoDa)}` : ''}${
        d.compilatoIl ? ` il ${escapa(data(d.compilatoIl.slice(0, 10)))}` : ''
      }.</p>`
    : `<p class="nota">I campi con * sono da compilare obbligatoriamente.</p>
<table><tbody><tr><th style="width:30%">Compilato da</th><td class="vuota"></td></tr><tr><th>Data</th><td class="vuota"></td></tr><tr><th>Firma</th><td class="vuota"></td></tr></tbody></table>`;
  const corpo = `${STILE_MODULO}<h1>${escapa(d.titolo)}</h1>
${d.descrizione && !d.valori ? `<p class="nota">${escapa(d.descrizione)}</p>` : ''}
${sezioni}
${firma}
${
  d.planimetrie?.length
    ? `<h2 style="break-before:page">Planimetrie dei locali</h2>\n${htmlPlanimetrie(d.planimetrie, 'h3')}`
    : ''
}`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo: d.titolo },
    corpo,
    dati: d,
    generatoIl,
  });
}

export interface CampoRegistroPdf {
  etichetta: string;
  tipo: string;
  unita?: string | undefined;
  opzioni?: readonly string[] | undefined;
}

export interface DatiRegistroVuotoPdf {
  nome: string;
  /** Punto di controllo o sede a cui è destinato il foglio. */
  destinazione: string | null;
  campi: CampoRegistroPdf[];
  righe: number;
}

/** Tipi di campo che su carta non si compilano (foto, allegati) o già previsti (data, firma). */
const ESCLUSI_SU_CARTA = new Set(['foto', 'allegato', 'firma', 'data_ora']);

export function pdfRegistroVuoto(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiRegistroVuotoPdf,
  generatoIl: Date,
) {
  const campi = d.campi.filter((c) => !ESCLUSI_SU_CARTA.has(c.tipo));
  const intestazioneCampo = (c: CampoRegistroPdf) => {
    const nota =
      c.tipo === 'si_no'
        ? 'Sì / No'
        : c.opzioni?.length
          ? c.opzioni.join(' / ')
          : c.unita
            ? c.unita
            : null;
    return `<th>${escapa(c.etichetta)}${nota ? `<br><span class="nota">${escapa(nota)}</span>` : ''}</th>`;
  };
  const colonne = campi.length + 3;
  const riga = `<tr>${'<td class="vuota"></td>'.repeat(colonne)}</tr>`;
  const corpo = `${STILE_MODULO}<h1>${escapa(d.nome)}</h1>
${d.destinazione ? `<p>${escapa(d.destinazione)}</p>` : ''}
<table><thead><tr><th style="width:10%">Data</th><th style="width:7%">Ora</th>${campi.map(intestazioneCampo).join('')}<th style="width:12%">Firma</th></tr></thead>
<tbody>${riga.repeat(d.righe)}</tbody></table>`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo: d.nome },
    corpo,
    dati: d,
    generatoIl,
    orizzontale: true,
  });
}
