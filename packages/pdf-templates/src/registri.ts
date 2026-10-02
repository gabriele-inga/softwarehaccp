/**
 * PDF dei registri di una sede in un periodo (F-077): raggruppati per registro e punto, ogni
 * controllo con tutte le sue versioni (la correzione accanto all'originale), esito, autore,
 * orari ed eventuali segnalazioni (tardiva, offline, correzione).
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface VersioneRegistro {
  versione: number;
  corrente: boolean;
  eseguitaIl: string;
  ricevutaIl: string;
  autore: string;
  esito: 'conforme' | 'non_conforme' | 'non_applicabile';
  valori: { etichetta: string; valore: string; fuoriLimite: boolean }[];
  azioneCorrettiva: string | null;
  note: string | null;
  tardiva: boolean;
  motivoRitardo: string | null;
  offline: boolean;
  motivoCorrezione: string | null;
}

export interface DatiRegistri {
  dal: string;
  al: string;
  registri: {
    nome: string;
    punti: { nome: string; locale: string | null; controlli: VersioneRegistro[][] }[];
  }[];
}

const ESITI = {
  conforme: 'Conforme',
  non_conforme: 'Fuori limite',
  non_applicabile: 'Non applicabile',
};

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

function riga(v: VersioneRegistro, piu: boolean): string {
  const segnalazioni = [
    v.tardiva ? `Inserita in ritardo${v.motivoRitardo ? `: ${v.motivoRitardo}` : ''}` : null,
    v.offline ? 'Registrata senza connessione' : null,
    v.motivoCorrezione ? `Correzione: ${v.motivoCorrezione}` : null,
    piu
      ? v.corrente
        ? `Versione ${String(v.versione)} (in vigore)`
        : `Versione ${String(v.versione)} (sostituita)`
      : null,
  ].filter((x): x is string => x !== null);
  const valori = v.valori
    .map(
      (x) =>
        `${escapa(x.etichetta)}: <strong>${escapa(x.valore)}</strong>${x.fuoriLimite ? ' (fuori limite)' : ''}`,
    )
    .join('<br>');
  const altro = [
    v.azioneCorrettiva ? `Azione correttiva: ${escapa(v.azioneCorrettiva)}` : null,
    v.note ? `Note: ${escapa(v.note)}` : null,
  ].filter(Boolean);
  return `<tr${v.corrente ? '' : ' class="sostituita"'}>
<td>${escapa(dataOra(v.eseguitaIl))}${v.ricevutaIl !== v.eseguitaIl ? `<br><span class="nota">ricevuta ${escapa(dataOra(v.ricevutaIl))}</span>` : ''}</td>
<td>${valori}${altro.length ? `<br>${altro.join('<br>')}` : ''}</td>
<td>${ESITI[v.esito]}</td>
<td>${escapa(v.autore)}</td>
<td>${segnalazioni.map(escapa).join('<br>')}</td>
</tr>`;
}

export function pdfRegistri(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiRegistri,
  generatoIl: Date,
) {
  const titolo = `Registri dal ${data(d.dal)} al ${data(d.al)}`;
  const sezioni = d.registri.map(
    (r) => `<h2>${escapa(r.nome)}</h2>
${r.punti
  .map(
    (p) => `<h3>${escapa(p.nome)}${p.locale ? ` · ${escapa(p.locale)}` : ''}</h3>
<table><thead><tr><th style="width:18%">Eseguita il</th><th>Valori</th><th style="width:12%">Esito</th><th style="width:15%">Autore</th><th style="width:20%">Segnalazioni</th></tr></thead><tbody>
${p.controlli.flatMap((versioni) => versioni.map((v) => riga(v, versioni.length > 1))).join('\n')}
</tbody></table>`,
  )
  .join('\n')}`,
  );
  const corpo = `<style>h3 { font-size: 10.5pt; margin: 4mm 0 1mm; } tr.sostituita td { color: #5c574f; text-decoration: line-through; text-decoration-thickness: 0.2mm; } tr.sostituita td:last-child { text-decoration: none; }</style>
<h1>${escapa(titolo)}</h1>
<p class="nota">Ogni controllo corretto è riportato con tutte le versioni: quella sostituita è barrata, accanto a quella in vigore.</p>
${sezioni.length ? sezioni.join('\n') : '<p>Nessuna registrazione nel periodo.</p>'}`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
