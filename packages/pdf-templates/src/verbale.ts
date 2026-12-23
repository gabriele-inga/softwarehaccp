/**
 * PDF di un verbale di visita (F-436): data, presenti, punti verificati, rilievi con le NC aperte
 * e azioni concordate con chi le fa, la scadenza e se sono state fatte. L'avvertenza la aggiunge
 * `documentoPdf` (disclaimer.ts); nessuna frase di conformità.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface RilievoPdf {
  numero: number;
  testo: string;
  /** Codice della NC aperta dal rilievo. */
  nc: string | null;
}
export interface AzionePdf {
  descrizione: string;
  responsabile: string;
  scadenza: string;
  /** Numero del rilievo da cui nasce. */
  rilievo: number | null;
  fattaIl: string | null;
}
export interface DatiVerbalePdf {
  sede: string;
  dataVisita: string;
  stato: string;
  redattoDa: string | null;
  chiusoIl: string | null;
  chiusoDa: string | null;
  presenti: string | null;
  puntiVerificati: string | null;
  note: string | null;
  rilievi: RilievoPdf[];
  azioni: AzionePdf[];
}

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });
/** Testo libero: a capo mantenuti. */
const testo = (t: string | null) => (t ? escapa(t).replace(/\n/g, '<br>') : '—');

export function pdfVerbaleVisita(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiVerbalePdf,
  generatoIl: Date,
) {
  const titolo = `Verbale di visita del ${data(d.dataVisita)}`;
  const rilievi = d.rilievi.length
    ? d.rilievi
        .map(
          (r) =>
            `<tr><td>${String(r.numero)}</td><td>${testo(r.testo)}</td><td>${testo(r.nc)}</td></tr>`,
        )
        .join('\n')
    : '<tr><td colspan="3">Nessun rilievo</td></tr>';
  const azioni = d.azioni.length
    ? d.azioni
        .map(
          (a) =>
            `<tr><td>${testo(a.descrizione)}</td><td>${escapa(a.responsabile)}</td><td>${escapa(data(a.scadenza))}</td><td>${a.rilievo === null ? '—' : String(a.rilievo)}</td><td>${a.fattaIl ? `fatta il ${escapa(data(a.fattaIl))}` : 'da fare'}</td></tr>`,
        )
        .join('\n')
    : '<tr><td colspan="5">Nessuna azione concordata</td></tr>';
  const corpo = `<h1>${escapa(titolo)}</h1>
<table><tbody>
<tr><th style="width:24%">Sede</th><td>${escapa(d.sede)}</td></tr>
<tr><th>Stato</th><td>${escapa(d.stato)}</td></tr>
<tr><th>Redatto da</th><td>${testo(d.redattoDa)}</td></tr>
<tr><th>Chiuso</th><td>${d.chiusoIl ? `${escapa(dataOra(d.chiusoIl))} — ${testo(d.chiusoDa)}` : '—'}</td></tr>
<tr><th>Presenti</th><td>${testo(d.presenti)}</td></tr>
<tr><th>Punti verificati</th><td>${testo(d.puntiVerificati)}</td></tr>
<tr><th>Note</th><td>${testo(d.note)}</td></tr>
</tbody></table>
<h2>Rilievi</h2>
<table><thead><tr><th style="width:6%">N.</th><th>Rilievo</th><th style="width:16%">NC</th></tr></thead><tbody>
${rilievi}
</tbody></table>
<h2>Azioni concordate</h2>
<table><thead><tr><th>Azione</th><th style="width:18%">Chi la fa</th><th style="width:12%">Entro il</th><th style="width:9%">Rilievo</th><th style="width:16%">Stato</th></tr></thead><tbody>
${azioni}
</tbody></table>`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
