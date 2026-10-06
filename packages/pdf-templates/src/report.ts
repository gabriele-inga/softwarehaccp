/**
 * PDF del confronto tra sedi e periodi (F-099): per ogni sede indice di completamento, fuori
 * limite e NC aperte/chiuse nei due periodi. Solo conteggi: nessun giudizio di conformità.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface ValoriReportPdf {
  attesi: number;
  inFinestra: number;
  indice: number | null;
  fuoriLimite: number;
  ncAperte: number;
  ncChiuse: number;
}

export interface DatiConfrontoPdf {
  dal: string;
  al: string;
  confrontoDal: string;
  confrontoAl: string;
  sedi: { nome: string; periodo: ValoriReportPdf; confronto: ValoriReportPdf }[];
  totale: { periodo: ValoriReportPdf; confronto: ValoriReportPdf };
}

const data = (iso: string) => iso.split('-').reverse().join('/');
const indice = (v: ValoriReportPdf) =>
  v.indice === null ? '—' : `${String(v.indice)}% (${String(v.inFinestra)}/${String(v.attesi)})`;

export function pdfConfrontoSedi(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiConfrontoPdf,
  generatoIl: Date,
) {
  const titolo = `Confronto tra sedi: ${data(d.dal)} – ${data(d.al)}`;
  const riga = (nome: string, p: ValoriReportPdf, c: ValoriReportPdf, totale = false) => {
    const td = (x: string) => (totale ? `<th>${x}</th>` : `<td>${x}</td>`);
    return `<tr>${td(escapa(nome))}${td(indice(p))}${td(indice(c))}${td(String(p.fuoriLimite))}${td(String(c.fuoriLimite))}${td(String(p.ncAperte))}${td(String(c.ncAperte))}${td(String(p.ncChiuse))}${td(String(c.ncChiuse))}</tr>`;
  };
  const corpo = `<h1>${escapa(titolo)}</h1>
<p>Periodo: dal ${escapa(data(d.dal))} al ${escapa(data(d.al))} · confronto: dal ${escapa(data(d.confrontoDal))} al ${escapa(data(d.confrontoAl))}.</p>
<p class="nota">Indice di completamento: controlli eseguiti nella finestra prevista sul totale dei controlli attesi. Fuori limite e NC sono conteggi del periodo.</p>
<table><thead>
<tr><th rowspan="2">Sede</th><th colspan="2">Indice di completamento</th><th colspan="2">Fuori limite</th><th colspan="2">NC aperte</th><th colspan="2">NC chiuse</th></tr>
<tr><th>Periodo</th><th>Confronto</th><th>Periodo</th><th>Confronto</th><th>Periodo</th><th>Confronto</th><th>Periodo</th><th>Confronto</th></tr>
</thead><tbody>
${d.sedi.map((s) => riga(s.nome, s.periodo, s.confronto)).join('\n')}
${riga('Totale', d.totale.periodo, d.totale.confronto, true)}
</tbody></table>`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo },
    corpo,
    dati: d,
    generatoIl,
    orizzontale: true,
  });
}
