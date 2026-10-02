/** Elenco dei documenti validi di una sede (F-079, pacchetto ispezione). */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface DatiElencoDocumenti {
  alGiorno: string;
  documenti: {
    titolo: string;
    categoria: string;
    aziendale: boolean;
    scadenza: string | null;
    versione: number | null;
    /** Percorso del file nel pacchetto, se incluso. */
    file: string | null;
  }[];
}

const data = (iso: string) => iso.split('-').reverse().join('/');

export function pdfElencoDocumenti(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiElencoDocumenti,
  generatoIl: Date,
) {
  const titolo = `Documenti validi al ${data(d.alGiorno)}`;
  const righe = d.documenti
    .map(
      (x) =>
        `<tr><td>${escapa(x.titolo)}</td><td>${escapa(x.categoria)}</td><td>${x.aziendale ? 'tutta l’azienda' : 'sede'}</td><td>${x.scadenza ? escapa(data(x.scadenza)) : 'nessuna'}</td><td>${x.versione === null ? '—' : String(x.versione)}</td><td>${x.file ? escapa(x.file) : '—'}</td></tr>`,
    )
    .join('\n');
  const corpo = `<h1>${escapa(titolo)}</h1>
${
  righe
    ? `<table><thead><tr><th>Documento</th><th style="width:16%">Categoria</th><th style="width:12%">Ambito</th><th style="width:12%">Scadenza</th><th style="width:9%">Versione</th><th style="width:22%">File nel pacchetto</th></tr></thead><tbody>${righe}</tbody></table>`
    : '<p>Nessun documento valido.</p>'
}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
