/**
 * PDF delle non conformità di una sede in un periodo (F-079): dati di ogni NC, storico degli
 * eventi e allegati elencati (i file restano nell'app).
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface NcPdf {
  codice: string;
  titolo: string;
  stato: string;
  origine: string;
  gravita: string | null;
  rilevataIl: string;
  rilevataDa: string;
  responsabile: string | null;
  descrizione: string | null;
  azioneImmediata: string | null;
  causa: string | null;
  azioneCorrettiva: string | null;
  scadenzaAzione: string | null;
  esitoVerifica: string | null;
  verificata: string | null;
  chiusaIl: string | null;
  eventi: { il: string; autore: string | null; testo: string }[];
  allegati: string[];
}

export interface DatiNc {
  dal: string;
  al: string;
  nc: NcPdf[];
}

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });
const testo = (t: string | null) => (t ? escapa(t) : '—');

export function pdfNc(intestazione: Omit<Intestazione, 'titolo'>, d: DatiNc, generatoIl: Date) {
  const titolo = `Non conformità dal ${data(d.dal)} al ${data(d.al)}`;
  const schede = d.nc
    .map(
      (n) => `<h2>${escapa(n.codice)} · ${escapa(n.titolo)}</h2>
<table><tbody>
<tr><th style="width:24%">Stato</th><td>${escapa(n.stato)}</td></tr>
<tr><th>Origine</th><td>${escapa(n.origine)}</td></tr>
<tr><th>Gravità</th><td>${testo(n.gravita)}</td></tr>
<tr><th>Rilevata</th><td>${escapa(dataOra(n.rilevataIl))} da ${escapa(n.rilevataDa)}</td></tr>
<tr><th>Responsabile</th><td>${testo(n.responsabile)}</td></tr>
<tr><th>Descrizione</th><td>${testo(n.descrizione)}</td></tr>
<tr><th>Azione immediata</th><td>${testo(n.azioneImmediata)}</td></tr>
<tr><th>Causa</th><td>${testo(n.causa)}</td></tr>
<tr><th>Azione correttiva</th><td>${testo(n.azioneCorrettiva)}${n.scadenzaAzione ? ` (entro il ${escapa(data(n.scadenzaAzione))})` : ''}</td></tr>
<tr><th>Verifica</th><td>${testo(n.esitoVerifica)}${n.verificata ? `<br><span class="nota">${escapa(n.verificata)}</span>` : ''}</td></tr>
<tr><th>Chiusa il</th><td>${n.chiusaIl ? escapa(dataOra(n.chiusaIl)) : '—'}</td></tr>
<tr><th>Allegati</th><td>${n.allegati.length ? n.allegati.map(escapa).join('<br>') : '—'}</td></tr>
</tbody></table>
<table><thead><tr><th style="width:18%">Quando</th><th style="width:20%">Chi</th><th>Storico</th></tr></thead><tbody>
${n.eventi.map((e) => `<tr><td>${escapa(dataOra(e.il))}</td><td>${testo(e.autore)}</td><td>${escapa(e.testo)}</td></tr>`).join('\n')}
</tbody></table>`,
    )
    .join('\n');
  const corpo = `<h1>${escapa(titolo)}</h1>
${schede || '<p>Nessuna non conformità rilevata nel periodo.</p>'}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
