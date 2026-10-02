/**
 * PDF di un audit interno (F-098): intestazione della verifica, esito di ogni voce della
 * checklist con le note e le NC aperte, riepilogo dei conteggi.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface VocePdfVerifica {
  sezione: string | null;
  testo: string;
  /** Conforme, non conforme, non applicabile oppure null se non compilata. */
  esito: string | null;
  note: string | null;
  /** Codice della NC aperta per la voce. */
  nc: string | null;
}

export interface DatiVerificaPdf {
  titolo: string;
  pianificataIl: string;
  eseguitaIl: string | null;
  stato: string;
  auditore: string | null;
  completataDa: string | null;
  note: string | null;
  voci: VocePdfVerifica[];
}

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });
const testo = (t: string | null) => (t ? escapa(t) : '—');

export function pdfVerificaInterna(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiVerificaPdf,
  generatoIl: Date,
) {
  const titolo = `Audit interno: ${d.titolo}`;
  const conta = (e: string | null) => d.voci.filter((v) => v.esito === e).length;
  const righe: string[] = [];
  let sezione: string | null = null;
  for (const v of d.voci) {
    if (v.sezione && v.sezione !== sezione) {
      sezione = v.sezione;
      righe.push(`<tr><th colspan="4">${escapa(v.sezione)}</th></tr>`);
    }
    righe.push(
      `<tr><td>${escapa(v.testo)}</td><td>${testo(v.esito)}</td><td>${testo(v.note)}</td><td>${testo(v.nc)}</td></tr>`,
    );
  }
  const corpo = `<h1>${escapa(titolo)}</h1>
<table><tbody>
<tr><th style="width:24%">Stato</th><td>${escapa(d.stato)}</td></tr>
<tr><th>Pianificato per il</th><td>${escapa(data(d.pianificataIl))}</td></tr>
<tr><th>Eseguito il</th><td>${d.eseguitaIl ? escapa(dataOra(d.eseguitaIl)) : '—'}</td></tr>
<tr><th>Auditore</th><td>${testo(d.auditore)}</td></tr>
<tr><th>Chiuso da</th><td>${testo(d.completataDa)}</td></tr>
<tr><th>Note</th><td>${testo(d.note)}</td></tr>
<tr><th>Riepilogo</th><td>Conformi: ${String(conta('conforme'))} · Non conformi: ${String(conta('non conforme'))} · Non applicabili: ${String(conta('non applicabile'))} · Da compilare: ${String(conta(null))}</td></tr>
</tbody></table>
<table><thead><tr><th>Voce</th><th style="width:16%">Esito</th><th style="width:28%">Note</th><th style="width:14%">NC</th></tr></thead><tbody>
${righe.join('\n')}
</tbody></table>`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
