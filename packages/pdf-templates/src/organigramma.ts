/**
 * PDF dell'organigramma e delle responsabilità (F-227, corsia B): Responsabili HACCP in carica e
 * addetti attivi per sede e mansione, generati dall'anagrafica. Pensato anche come allegato del
 * manuale HACCP. Nessun giudizio di conformità.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface PersonaOrganigrammaPdf {
  nome: string;
  mansione: string | null;
  /** Ruolo nell'app già in parole (`null` = nessun accesso all'app). */
  ruolo: string | null;
}
export interface GruppoOrganigrammaPdf {
  mansione: string | null;
  addetti: PersonaOrganigrammaPdf[];
}
type ResponsabilePdf = PersonaOrganigrammaPdf & { dal: string };
export interface DatiOrganigrammaPdf {
  data: string;
  responsabileAziendale: ResponsabilePdf | null;
  sedi: { nome: string; responsabile: ResponsabilePdf | null; gruppi: GruppoOrganigrammaPdf[] }[];
  senzaSede: GruppoOrganigrammaPdf[];
}

const data = (iso: string) => iso.split('-').reverse().join('/');

const responsabile = (r: ResponsabilePdf | null, etichetta: string) =>
  `<p><strong>${etichetta}:</strong> ${
    r
      ? `${escapa(r.nome)}${r.mansione ? ` (${escapa(r.mansione)})` : ''}, in carica dal ${data(r.dal)}`
      : 'non nominato'
  }</p>`;

function gruppi(g: GruppoOrganigrammaPdf[]): string {
  if (g.length === 0) return '<p>Nessun addetto attivo.</p>';
  const righe = g
    .flatMap((x) =>
      x.addetti.map(
        (a, i) =>
          `<tr><td>${i === 0 ? escapa(x.mansione ?? 'Mansione non indicata') : ''}</td><td>${escapa(
            a.nome,
          )}</td><td>${escapa(a.ruolo ?? '—')}</td></tr>`,
      ),
    )
    .join('\n');
  return `<table><thead><tr><th>Mansione</th><th>Addetto</th><th>Ruolo nell’app</th></tr></thead><tbody>
${righe}
</tbody></table>`;
}

export function pdfOrganigramma(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiOrganigrammaPdf,
  generatoIl: Date,
) {
  const titolo = 'Organigramma e responsabilità';
  const sedi = d.sedi
    .map(
      (s) => `<h2>${escapa(s.nome)}</h2>
${responsabile(s.responsabile, 'Responsabile HACCP della sede')}
${gruppi(s.gruppi)}`,
    )
    .join('\n');
  const corpo = `<h1>${titolo}</h1>
<p>Situazione al ${data(d.data)}, generata dall’anagrafica degli addetti e dalle nomine dei Responsabili HACCP.</p>
${responsabile(d.responsabileAziendale, 'Responsabile HACCP aziendale')}
${sedi}
${d.senzaSede.length > 0 ? `<h2>Addetti di tutta l’azienda (senza sede)</h2>\n${gruppi(d.senzaSede)}` : ''}
<p class="nota">Contenuti inseriti dall’azienda: da aggiornare quando cambiano addetti, mansioni o nomine.</p>`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
