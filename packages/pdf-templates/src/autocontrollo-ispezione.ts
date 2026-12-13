/**
 * F-252: PDF del sistema di autocontrollo per il pacchetto dell'ispezione (F-079): una procedura
 * in vigore (F-231), gli strumenti di misura con le verifiche del periodo (F-221), il piano di
 * campionamento con gli esiti del periodo (F-222) e il registro dei riesami firmati (F-228).
 * Solo dati registrati: nessun giudizio di conformità, valori riportati come scritti.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';
import { markdownHtml } from './piano.js';

type N = string | null;

const t = (x: N | undefined) => (x && x.trim() !== '' ? escapa(x) : '—');
const dataIt = (d: N) => (d ? escapa(d.slice(0, 10).split('-').reverse().join('/')) : '—');
const numero = (n: number | null) =>
  n === null ? '—' : escapa(new Intl.NumberFormat('it-IT', { maximumFractionDigits: 6 }).format(n));
const etichetta = (s: string) =>
  escapa((s.charAt(0).toUpperCase() + s.slice(1)).replaceAll('_', ' '));

function tabella(intestazioni: string[], righe: string[][], vuoto: string): string {
  if (righe.length === 0) return `<p class="nota">${escapa(vuoto)}</p>`;
  return `<table><thead><tr>${intestazioni.map((h) => `<th>${escapa(h)}</th>`).join('')}</tr></thead><tbody>${righe
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

const periodo = (dal: string, al: string) => `<p>Periodo: dal ${dataIt(dal)} al ${dataIt(al)}.</p>`;

// ── Procedura ──

export interface DatiProceduraPdf {
  titolo: string;
  /** `true` se vale per tutta l'azienda. */
  aziendale: boolean;
  versione: number;
  approvataIl: string;
  approvataDa: string;
  /** Sezioni nell'ordine della procedura, con il titolo leggibile (testo in markdown). */
  sezioni: { titolo: string; testo: string }[];
  sezioniPiano: string[];
  modelliRegistro: string[];
  puntiControllo: string[];
}

export function pdfProcedura(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiProceduraPdf,
  generatoIl: Date,
) {
  const titolo = `Procedura — ${d.titolo}`;
  const collegamenti: [string, string[]][] = [
    ['Sezioni del piano HACCP', d.sezioniPiano],
    ['Registri', d.modelliRegistro],
    ['Punti di controllo', d.puntiControllo],
  ];
  const corpo = `<h1>${escapa(titolo)}</h1>
<p>Versione ${String(d.versione)} in vigore, approvata il ${dataIt(d.approvataIl)} da ${escapa(d.approvataDa)} · ${d.aziendale ? 'tutta l’azienda' : 'sede'}.</p>
${d.sezioni
  .map(
    (s) =>
      `<h2>${escapa(s.titolo)}</h2>${s.testo.trim() === '' ? '<p class="nota">—</p>' : markdownHtml(s.testo)}`,
  )
  .join('\n')}
${collegamenti
  .filter(([, v]) => v.length > 0)
  .map(([k, v]) => `<p><strong>${escapa(k)}:</strong> ${v.map(escapa).join(', ')}</p>`)
  .join('\n')}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}

// ── Strumenti di misura ──

export interface DatiStrumentiIspezionePdf {
  dal: string;
  al: string;
  strumenti: {
    nome: string;
    tipo: string;
    codice: N;
    attrezzatura: N;
    ultimaVerificaIl: N;
    ultimoEsito: N;
    prossimaVerificaIl: N;
  }[];
  verifiche: {
    strumento: string;
    codice: N;
    unitaMisura: N;
    tipo: string;
    eseguitaIl: string;
    eseguitaDa: string;
    valoreRiferimento: number | null;
    valoreLetto: number | null;
    tolleranza: number | null;
    esito: string;
    note: N;
    certificati: string[];
  }[];
}

export function pdfStrumentiIspezione(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiStrumentiIspezionePdf,
  generatoIl: Date,
) {
  const titolo = 'Strumenti di misura e verifiche';
  const corpo = `<h1>${escapa(titolo)}</h1>
${periodo(d.dal, d.al)}
<h2>Strumenti attivi della sede</h2>
${tabella(
  ['Strumento', 'Tipo', 'Codice', 'Attrezzatura', 'Ultima verifica', 'Esito', 'Prossima verifica'],
  d.strumenti.map((s) => [
    escapa(s.nome),
    etichetta(s.tipo),
    t(s.codice),
    t(s.attrezzatura),
    dataIt(s.ultimaVerificaIl),
    s.ultimoEsito ? etichetta(s.ultimoEsito) : '—',
    dataIt(s.prossimaVerificaIl),
  ]),
  'Nessuno strumento attivo.',
)}
<h2>Verifiche e tarature del periodo</h2>
${tabella(
  [
    'Data',
    'Strumento',
    'Tipo',
    'Riferimento',
    'Letto',
    'Tolleranza',
    'Esito',
    'Eseguita da',
    'Note',
    'Rapporti allegati',
  ],
  d.verifiche.map((v) => {
    const u = v.unitaMisura ? ` ${escapa(v.unitaMisura)}` : '';
    return [
      dataIt(v.eseguitaIl),
      `${escapa(v.strumento)}${v.codice ? ` (${escapa(v.codice)})` : ''}`,
      etichetta(v.tipo),
      `${numero(v.valoreRiferimento)}${v.valoreRiferimento === null ? '' : u}`,
      `${numero(v.valoreLetto)}${v.valoreLetto === null ? '' : u}`,
      v.tolleranza === null ? '—' : `± ${numero(v.tolleranza)}${u}`,
      etichetta(v.esito),
      escapa(v.eseguitaDa),
      t(v.note),
      v.certificati.length > 0 ? v.certificati.map(escapa).join('<br>') : '—',
    ];
  }),
  'Nessuna verifica registrata nel periodo.',
)}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}

// ── Analisi di laboratorio ──

export interface DatiAnalisiIspezionePdf {
  dal: string;
  al: string;
  voci: {
    nome: string;
    matrice: string;
    oggetto: string;
    pericolo: string;
    laboratorio: N;
    ultimoCampionamentoIl: N;
    prossimoIl: N;
  }[];
  esiti: {
    voce: string;
    matrice: string;
    campionatoIl: string;
    laboratorio: string;
    numeroReferto: N;
    esito: string;
    referti: string[];
  }[];
}

export function pdfAnalisiIspezione(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiAnalisiIspezionePdf,
  generatoIl: Date,
) {
  const titolo = 'Piano di campionamento ed esiti di laboratorio';
  const corpo = `<h1>${escapa(titolo)}</h1>
${periodo(d.dal, d.al)}
<h2>Voci attive del piano di campionamento</h2>
${tabella(
  ['Voce', 'Matrice', 'Oggetto', 'Pericolo', 'Laboratorio', 'Ultimo campionamento', 'Prossimo'],
  d.voci.map((v) => [
    escapa(v.nome),
    etichetta(v.matrice),
    escapa(v.oggetto),
    escapa(v.pericolo),
    t(v.laboratorio),
    dataIt(v.ultimoCampionamentoIl),
    dataIt(v.prossimoIl),
  ]),
  'Nessuna voce attiva.',
)}
<h2>Esiti del periodo</h2>
${tabella(
  ['Campionato il', 'Voce', 'Matrice', 'Laboratorio', 'Referto', 'Esito', 'File'],
  d.esiti.map((e) => [
    dataIt(e.campionatoIl),
    escapa(e.voce),
    etichetta(e.matrice),
    escapa(e.laboratorio),
    t(e.numeroReferto),
    etichetta(e.esito),
    e.referti.length > 0 ? e.referti.map(escapa).join('<br>') : '—',
  ]),
  'Nessun esito registrato nel periodo.',
)}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}

// ── Riesami del piano ──

const ESITI_RIESAME: Record<string, string> = {
  nessuna_modifica: 'Nessuna modifica necessaria',
  modifiche_necessarie: 'Modifiche necessarie',
};

export interface DatiRiesamiPdf {
  piani: {
    titolo: string;
    aziendale: boolean;
    riesami: {
      eseguitoIl: string;
      esito: string;
      eseguitoDa: string;
      modifiche: N;
      note: N;
      firmatoIl: N;
    }[];
  }[];
}

export function pdfRiesami(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiRiesamiPdf,
  generatoIl: Date,
) {
  const titolo = 'Registro dei riesami del piano HACCP';
  const corpo = `<h1>${escapa(titolo)}</h1>
${
  d.piani.length === 0
    ? '<p class="nota">Nessun piano HACCP approvato.</p>'
    : d.piani
        .map(
          (p) => `<h2>${escapa(p.titolo)}${p.aziendale ? ' (piano aziendale)' : ''}</h2>
${tabella(
  ['Eseguito il', 'Esito', 'Eseguito da', 'Modifiche', 'Note', 'Firmato il'],
  p.riesami.map((r) => [
    dataIt(r.eseguitoIl),
    escapa(ESITI_RIESAME[r.esito] ?? r.esito),
    escapa(r.eseguitoDa),
    t(r.modifiche),
    t(r.note),
    dataIt(r.firmatoIl),
  ]),
  'Nessun riesame firmato.',
)}`,
        )
        .join('\n')
}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
