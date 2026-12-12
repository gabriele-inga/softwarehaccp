/**
 * PDF della matrice della contaminazione crociata di una sede (F-321, corsia B): coppie
 * sorgente → destinazione con misure e responsabile scritti dall'azienda (Reg. CE 852/2004
 * All. II cap. II punto 1, cap. IX punti 3 e 9). Nessun giudizio di conformità.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface DatiContaminazionePdf {
  righe: {
    sorgente: string;
    destinazione: string;
    tipo: string;
    allergeni: string[];
    pericolo: string;
    misure: string[];
    descrizioneMisure: string | null;
    responsabile: string | null;
    pulizia: string | null;
    /** F-323: prodotto di pulizia con il dosaggio. */
    prodotto?: string | null;
  }[];
}

export function pdfContaminazione(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiContaminazionePdf,
  generatoIl: Date,
) {
  const titolo = 'Matrice della contaminazione crociata';
  const righe = d.righe
    .map(
      (r) =>
        `<tr><td>${escapa(r.sorgente)}</td><td>${escapa(r.destinazione)}</td><td>${escapa(r.tipo)}${
          r.allergeni.length > 0 ? `<br>${escapa(r.allergeni.join(', '))}` : ''
        }</td><td>${escapa(r.pericolo)}</td><td>${escapa(r.misure.join(', '))}${
          r.descrizioneMisure ? `<br>${escapa(r.descrizioneMisure)}` : ''
        }${r.pulizia ? `<br>Piano pulizie: ${escapa(r.pulizia)}` : ''}${
          r.prodotto ? `<br>Prodotto: ${escapa(r.prodotto)}` : ''
        }</td><td>${escapa(r.responsabile ?? '')}</td></tr>`,
    )
    .join('\n');
  const corpo = `<h1>${titolo}</h1>
<p>Coppie sorgente → destinazione individuate dall’azienda, con le misure per evitare la contaminazione tra e durante le operazioni (Reg. CE 852/2004, Allegato II, capitolo II punto 1 e capitolo IX punti 3 e 9).</p>
${
  d.righe.length === 0
    ? '<p>Nessuna coppia registrata.</p>'
    : `<table><thead><tr><th>Sorgente</th><th>Destinazione</th><th>Tipo</th><th>Pericolo</th><th>Misure</th><th>Responsabile</th></tr></thead><tbody>
${righe}
</tbody></table>`
}
<p class="nota">Contenuti scritti dall’azienda: da verificare e aggiornare quando cambiano locali, attrezzature o lavorazioni.</p>`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo },
    corpo,
    dati: d,
    generatoIl,
    orizzontale: true,
  });
}
