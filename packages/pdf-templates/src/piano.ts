/**
 * PDF di una versione del piano HACCP (F-078): sezioni, diagramma, fasi, analisi dei pericoli,
 * CCP/CP, riferimenti normativi e storico delle revisioni. La versione approvata riporta chi
 * l'ha approvata, quando e l'hash dello snapshot; le altre la filigrana "BOZZA". L'impronta del
 * documento copre solo snapshot e approvazione: la stessa versione approvata ha sempre la stessa.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';
import {
  schedaProdotto,
  STILI_PRODOTTO_FINITO,
  type ProdottoFinitoPdf,
} from './prodotti-finiti.js';

export interface SnapshotPianoPdf {
  titolo: string;
  numero: number;
  sezioni: { chiave: string; titolo: string; contenuto: string; riferimenti: string[] }[];
  fasi: { codice: string | null; nome: string; descrizione: string | null; precedenti: string[] }[];
  pericoli: {
    fase: string;
    categoria: string;
    descrizione: string;
    valutazione: Record<string, number>;
    significativo: boolean;
    misureControllo: string | null;
  }[];
  puntiCritici: {
    codice: string;
    tipo: string;
    fase: string;
    pericolo: string | null;
    limitiCritici: string | null;
    monitoraggio: string | null;
    azioniCorrettive: string | null;
    verifiche: string | null;
    responsabile: string | null;
  }[];
  /** F-330: schede dei prodotti finiti (assenti nelle versioni congelate prima di F-330). */
  prodotti?: ProdottoFinitoPdf[];
}

/**
 * F-403 (B-21): matrice del rischio del tenant (stessa forma di `MatriceRischio` di
 * `@haccp/shared`), per scrivere la valutazione con le etichette dei livelli e il valore.
 */
export interface MatriceRischioPdf {
  assi: { chiave: string; etichetta: string; livelli: { valore: number; etichetta: string }[] }[];
  operazione: 'prodotto' | 'somma';
  soglie: { da: number; etichetta: string }[];
}

/** Nomi leggibili delle chiavi più comuni, se la matrice non è configurata. */
const NOMI_ASSI: Record<string, string> = { gravita: 'Gravità', probabilita: 'Probabilità' };
const nomeAsse = (k: string) => {
  const n = NOMI_ASSI[k] ?? k.replace(/_/g, ' ');
  return n.charAt(0).toLocaleUpperCase('it') + n.slice(1);
};

/**
 * F-403 (B-21): «Gravità: Media», «Probabilità: Media» e «Valore 4 · Medio» come nell'app (stesso
 * calcolo di `valutaMatrice`), non le chiavi interne.
 */
export function testoValutazione(
  valutazione: Record<string, number>,
  matrice: MatriceRischioPdf | null | undefined,
): string {
  if (!matrice)
    return Object.entries(valutazione)
      .map(([k, v]) => `${escapa(nomeAsse(k))}: ${String(v)}`)
      .join('<br>');
  const righe: string[] = [];
  const valori: number[] = [];
  for (const asse of matrice.assi) {
    const x = valutazione[asse.chiave];
    if (x === undefined) continue;
    const livello = asse.livelli.find((l) => l.valore === x);
    righe.push(`${escapa(asse.etichetta)}: ${escapa(livello?.etichetta ?? String(x))}`);
    if (livello) valori.push(x);
  }
  if (righe.length === 0) return '—';
  if (valori.length === matrice.assi.length) {
    const punteggio =
      matrice.operazione === 'prodotto'
        ? valori.reduce((a, b) => a * b, 1)
        : valori.reduce((a, b) => a + b, 0);
    const soglia = [...matrice.soglie].sort((a, b) => b.da - a.da).find((x) => punteggio >= x.da);
    righe.push(
      `<strong>Valore ${String(punteggio)}${soglia ? ` · ${escapa(soglia.etichetta)}` : ''}</strong>`,
    );
  }
  return righe.join('<br>');
}

export type StatoVersionePiano =
  'bozza' | 'in_approvazione' | 'approvata' | 'rifiutata' | 'superata';

export interface DatiPiano {
  stato: StatoVersionePiano;
  snapshot: SnapshotPianoPdf;
  approvazione: { da: string; il: string; hashSnapshot: string } | null;
  /** Diagramma di flusso come data URL di immagine. */
  diagramma: string | null;
  /** F-403: matrice del rischio in uso, per la colonna «Valutazione» dei pericoli. */
  matrice?: MatriceRischioPdf | null;
  /** F-096: diagramma delle fasi già disposto (frecce dai predecessori, CCP/CP evidenziati). */
  diagrammaFasi?: DiagrammaFasiPdf | null;
  /**
   * F-233: riepilogo delle evidenze della cultura della sicurezza alimentare registrate nel
   * programma alla data del documento, stampato dopo la sezione `cultura_sicurezza`. Non fa
   * parte della versione approvata (né dell'impronta del documento).
   */
  cultura?: RiepilogoCulturaPdf | null;
  storico: {
    numero: number;
    stato: StatoVersionePiano;
    approvataIl: string | null;
    approvataDa: string | null;
    note: string | null;
  }[];
}

export interface RiepilogoCulturaPdf {
  /** Data (ISO) a cui si riferiscono i conteggi. */
  alIl: string;
  punti: {
    chiave: string;
    titolo: string;
    riferimento: string;
    evidenze: number;
    ultimaEvidenzaIl: string | null;
    indicatori: { chiave: string; valore: number | string | null }[];
  }[];
}

/** Chiave della sezione a cui segue il riepilogo (`CHIAVE_SEZIONE_CULTURA` di `@haccp/shared`). */
export const CHIAVE_CULTURA_PDF = 'cultura_sicurezza';

const INDICATORI_CULTURA: Record<string, string> = {
  addettiAttivi: 'Addetti attivi',
  addettiConAttestato: 'Addetti con formazione registrata',
  attestatiScaduti: 'Attestati con data di scadenza passata',
  comunicazioni: 'Comunicazioni al personale',
  segnalazioni: 'Segnalazioni del personale',
  segnalazioniNc: 'Segnalazioni diventate non conformità',
  attrezzatureAttive: 'Attrezzature attive',
  strumentiAttivi: 'Strumenti di misura attivi',
  versioniApprovate: 'Versioni del piano approvate',
  ultimaApprovazioneIl: 'Ultima approvazione del piano',
  proposteAperte: 'Proposte di aggiornamento aperte',
  ncAperte: 'Non conformità aperte',
  verificheCompletate: 'Audit interni completati',
  ultimoRiesameIl: 'Ultimo riesame firmato',
};

const dataBreve = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

/** F-233: tabella delle evidenze per punto, solo conteggi e date (nessun giudizio). */
export function htmlRiepilogoCultura(c: RiepilogoCulturaPdf): string {
  const valore = (v: number | string | null) =>
    v === null ? '—' : typeof v === 'number' ? String(v) : escapa(dataBreve(v));
  const righe = c.punti
    .map((p) => {
      const ultima = p.ultimaEvidenzaIl
        ? ` (ultima il ${escapa(dataBreve(p.ultimaEvidenzaIl))})`
        : '';
      const evidenze =
        p.evidenze === 0
          ? 'nessuna evidenza registrata'
          : `evidenze registrate: ${String(p.evidenze)}${ultima}`;
      const indicatori = p.indicatori
        .map((i) => `${escapa(INDICATORI_CULTURA[i.chiave] ?? i.chiave)}: ${valore(i.valore)}`)
        .join('<br>');
      return `<tr><td>${escapa(p.titolo)}<br><span class="nota">${escapa(p.riferimento)}</span></td><td>${evidenze}</td><td>${indicatori || '—'}</td></tr>`;
    })
    .join('\n');
  return `<h3>Evidenze registrate nel programma al ${escapa(dataBreve(c.alIl))}</h3>
<p class="nota">Conteggi dei dati presenti nel programma alla data del documento: non fanno parte della versione approvata e non esprimono un giudizio.</p>
<table><thead><tr><th style="width:32%">Punto</th><th style="width:28%">Evidenze</th><th>Dati collegati</th></tr></thead><tbody>
${righe}
</tbody></table>`;
}

export interface DiagrammaFasiPdf {
  larghezza: number;
  altezza: number;
  nodo: { larghezza: number; altezza: number };
  nodi: { x: number; y: number; etichetta: string; tipo: string | null }[];
  archi: { x1: number; y1: number; x2: number; y2: number }[];
}

/** F-096: diagramma delle fasi in SVG (vettoriale, scalato alla larghezza della pagina). */
export function svgDiagrammaFasi(d: DiagrammaFasiPdf): string {
  const colore = (tipo: string | null) =>
    tipo === 'CCP' ? '#991b1b' : tipo === 'CP' ? '#854d0e' : '#5c574f';
  const corto = (t: string) => (t.length > 28 ? `${t.slice(0, 27)}…` : t);
  const nodi = d.nodi
    .map(
      (n) =>
        `<g><rect x="${String(n.x)}" y="${String(n.y)}" width="${String(d.nodo.larghezza)}" height="${String(d.nodo.altezza)}" rx="8" fill="#ffffff" stroke="${colore(n.tipo)}" stroke-width="${n.tipo ? '3' : '1.5'}"/>` +
        `<text x="${String(n.x + d.nodo.larghezza / 2)}" y="${String(n.y + (n.tipo ? 26 : 37))}" text-anchor="middle" font-size="14">${escapa(corto(n.etichetta))}</text>` +
        (n.tipo
          ? `<text x="${String(n.x + d.nodo.larghezza / 2)}" y="${String(n.y + 48)}" text-anchor="middle" font-size="12" font-weight="bold" fill="${colore(n.tipo)}">${escapa(n.tipo)}</text>`
          : '') +
        '</g>',
    )
    .join('');
  const archi = d.archi
    .map(
      (a) =>
        `<line x1="${String(a.x1)}" y1="${String(a.y1)}" x2="${String(a.x2)}" y2="${String(a.y2)}" stroke="#5c574f" stroke-width="1.5" marker-end="url(#punta)"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(d.larghezza)} ${String(d.altezza)}" style="width:100%;max-height:220mm" role="img" aria-label="Diagramma di flusso delle fasi"><defs><marker id="punta" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#5c574f"/></marker></defs>${archi}${nodi}</svg>`;
}

const STATI: Record<StatoVersionePiano, string> = {
  bozza: 'bozza',
  in_approvazione: 'in approvazione',
  approvata: 'approvata',
  rifiutata: 'rifiutata',
  superata: 'superata',
};

const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

const IMMAGINE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Grassetto `**…**` e corsivo `_…_` su testo già escapato. */
function inline(testo: string): string {
  return escapa(testo)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_/g, '$1<em>$2</em>');
}

/** Markdown essenziale delle sezioni (titoli, elenchi, paragrafi) come HTML sicuro. */
export function markdownHtml(testo: string): string {
  const out: string[] = [];
  let elenco: { ordinato: boolean; voci: string[] } | null = null;
  let paragrafo: string[] = [];
  const chiudi = () => {
    if (paragrafo.length > 0) out.push(`<p>${inline(paragrafo.join(' '))}</p>`);
    paragrafo = [];
    if (elenco) {
      const tag = elenco.ordinato ? 'ol' : 'ul';
      out.push(`<${tag}>${elenco.voci.map((v) => `<li>${inline(v)}</li>`).join('')}</${tag}>`);
      elenco = null;
    }
  };
  for (const riga of testo.split('\n')) {
    const titolo = /^(#{1,3})\s+(.*)$/.exec(riga);
    const voce = /^\s*(?:([-*])|(\d+)\.)\s+(.*)$/.exec(riga);
    if (titolo) {
      chiudi();
      out.push(`<p><strong>${inline(titolo[2] ?? '')}</strong></p>`);
    } else if (voce) {
      if (paragrafo.length > 0) chiudi();
      const ordinato = voce[2] !== undefined;
      if (elenco && elenco.ordinato !== ordinato) chiudi();
      elenco ??= { ordinato, voci: [] };
      elenco.voci.push(voce[3] ?? '');
    } else if (riga.trim() === '') chiudi();
    else {
      if (elenco) chiudi();
      paragrafo.push(riga.trim());
    }
  }
  chiudi();
  return out.join('\n');
}

const testo = (t: string | null) => (t ? escapa(t) : '—');

export function pdfPiano(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiPiano,
  generatoIl: Date,
) {
  const s = d.snapshot;
  const titolo = `${s.titolo} · versione ${String(s.numero)}`;
  const approvato = d.stato === 'approvata' || d.stato === 'superata';
  const riferimenti = [...new Set(s.sezioni.flatMap((x) => x.riferimenti))].sort();
  const filigrana = approvato ? '' : '<div class="filigrana" aria-hidden="true">BOZZA</div>';
  const stato = d.approvazione
    ? `<p class="riquadro">Versione ${String(s.numero)} ${STATI[d.stato]}. Approvata da ${escapa(d.approvazione.da)} il ${escapa(dataOra(d.approvazione.il))} con firma elettronica.<br>Hash SHA-256 dello snapshot approvato: <span class="hash">${escapa(d.approvazione.hashSnapshot)}</span></p>`
    : `<p class="riquadro">Versione ${String(s.numero)} ${STATI[d.stato]}: non approvata, non in vigore.</p>`;
  const sezioni = s.sezioni
    .map(
      (x) => `<h2>${escapa(x.titolo)}</h2>
${x.contenuto.trim() ? markdownHtml(x.contenuto) : '<p class="nota">Sezione da completare.</p>'}
${x.riferimenti.length ? `<p class="nota">Riferimenti: ${x.riferimenti.map(escapa).join('; ')}</p>` : ''}
${x.chiave === CHIAVE_CULTURA_PDF && d.cultura ? htmlRiepilogoCultura(d.cultura) : ''}`,
    )
    .join('\n');
  // F-330: descrizione dei prodotti e uso previsto, prima del diagramma di flusso.
  const prodotti = !s.prodotti
    ? ''
    : `<h2>Descrizione dei prodotti</h2>
<p class="nota">Schede dei prodotti finiti dalle ricette (composizione, allergeni, durata dall’etichetta e testi dell’operatore)${approvato ? ', come erano all’approvazione della versione' : ', alla data di stampa'}.</p>
${s.prodotti.length > 0 ? s.prodotti.map(schedaProdotto).join('\n') : '<p class="nota">Nessun prodotto finito registrato: <span class="mancante">da completare</span>.</p>'}`;
  const diagramma = [
    d.diagramma && IMMAGINE.test(d.diagramma)
      ? `<h2>Diagramma di flusso</h2><img src="${d.diagramma}" alt="" style="max-width:100%;max-height:200mm">`
      : '',
    d.diagrammaFasi && d.diagrammaFasi.nodi.length > 0
      ? `<h2>Diagramma delle fasi</h2>${svgDiagrammaFasi(d.diagrammaFasi)}<p class="nota">In evidenza le fasi con CCP e CP.</p>`
      : '',
  ].join('\n');
  const fasi = s.fasi.length
    ? `<h2>Fasi del processo</h2><table><thead><tr><th style="width:10%">Codice</th><th style="width:22%">Fase</th><th>Descrizione</th><th style="width:22%">Dopo</th></tr></thead><tbody>
${s.fasi.map((f) => `<tr><td>${testo(f.codice)}</td><td>${escapa(f.nome)}</td><td>${testo(f.descrizione)}</td><td>${f.precedenti.length ? f.precedenti.map(escapa).join(', ') : '—'}</td></tr>`).join('\n')}
</tbody></table>`
    : '';
  const pericoli = s.pericoli.length
    ? `<h2>Analisi dei pericoli</h2><table><thead><tr><th style="width:15%">Fase</th><th style="width:12%">Categoria</th><th>Pericolo</th><th style="width:15%">Valutazione</th><th style="width:10%">Significativo</th><th style="width:20%">Misure di controllo</th></tr></thead><tbody>
${s.pericoli
  .map(
    (p) =>
      `<tr><td>${escapa(p.fase)}</td><td>${escapa(p.categoria)}</td><td>${escapa(p.descrizione)}</td><td>${testoValutazione(p.valutazione, d.matrice)}</td><td>${p.significativo ? 'sì' : 'no'}</td><td>${testo(p.misureControllo)}</td></tr>`,
  )
  .join('\n')}
</tbody></table>${d.matrice && approvato ? '<p class="nota">Livelli e valore secondo la matrice del rischio in uso alla data di stampa.</p>' : ''}`
    : '';
  const punti = s.puntiCritici.length
    ? `<h2>Punti critici</h2>${s.puntiCritici
        .map(
          (c) => `<h3>${escapa(c.tipo.toUpperCase())} ${escapa(c.codice)} · ${escapa(c.fase)}</h3>
<table><tbody>
<tr><th style="width:25%">Pericolo</th><td>${testo(c.pericolo)}</td></tr>
<tr><th>Limiti critici</th><td>${testo(c.limitiCritici)}</td></tr>
<tr><th>Monitoraggio</th><td>${testo(c.monitoraggio)}</td></tr>
<tr><th>Azioni correttive</th><td>${testo(c.azioniCorrettive)}</td></tr>
<tr><th>Verifiche</th><td>${testo(c.verifiche)}</td></tr>
<tr><th>Responsabile</th><td>${testo(c.responsabile)}</td></tr>
</tbody></table>`,
        )
        .join('\n')}`
    : '';
  const norme = riferimenti.length
    ? `<h2>Riferimenti normativi</h2><ul>${riferimenti.map((r) => `<li>${escapa(r)}</li>`).join('')}</ul>`
    : '';
  const storico = `<h2>Storico delle revisioni</h2><table><thead><tr><th style="width:10%">Versione</th><th style="width:16%">Stato</th><th style="width:30%">Approvazione</th><th>Note</th></tr></thead><tbody>
${d.storico
  .map(
    (v) =>
      `<tr><td>${String(v.numero)}</td><td>${STATI[v.stato]}</td><td>${v.approvataIl ? `${escapa(v.approvataDa ?? '')} il ${escapa(dataOra(v.approvataIl))}` : '—'}</td><td>${testo(v.note)}</td></tr>`,
  )
  .join('\n')}
</tbody></table>`;
  const corpo = `<style>
h3 { font-size: 10.5pt; margin: 4mm 0 1mm; break-after: avoid; }
${STILI_PRODOTTO_FINITO}
.riquadro { border: 0.3mm solid #c9c3b8; background: #f7f4ef; padding: 2mm 3mm; }
.hash { font-family: monospace; font-size: 8pt; word-break: break-all; }
.filigrana { position: fixed; top: 40%; left: 0; right: 0; text-align: center; font-size: 80pt; font-weight: bold; color: rgba(160, 30, 30, 0.12); transform: rotate(-30deg); z-index: -1; }
</style>
${filigrana}
<h1>${escapa(s.titolo)}</h1>
${stato}
${sezioni}
${prodotti}
${diagramma}
${fasi}
${pericoli}
${punti}
${norme}
${storico}`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo },
    corpo,
    dati: { snapshot: s, approvazione: d.approvazione },
    generatoIl,
  });
}
