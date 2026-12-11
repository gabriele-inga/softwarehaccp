/**
 * PDF delle schede prodotto (F-322, corsia B): descrizione del prodotto finito e uso previsto
 * per il piano HACCP e il manuale (Comunicazione 2022/C 355/01, All. II punti 4.2–4.3). Testi
 * dell'operatore; campi vuoti segnalati come «da compilare». Nessun giudizio di conformità.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

type Campo =
  | 'origineMaterie'
  | 'caratteristiche'
  | 'trasformazione'
  | 'confezionamento'
  | 'distribuzione'
  | 'criteri'
  | 'usoPrevisto'
  | 'consumatori';

export interface DatiSchedeProdottoPdf {
  prodotti: {
    nome: string;
    campi: Record<Campo, string | null>;
    ingredienti: string[];
    contiene: string[];
    tracce: string[];
    completo: boolean;
    etichetta: {
      tipoData: 'scadenza' | 'tmc' | 'tmc_mese' | null;
      giorniDurata: number | null;
      conservazione: string | null;
      istruzioniUso: string | null;
    } | null;
    aggiornatoIl: string | null;
  }[];
}

const TITOLI: Record<Campo, string> = {
  origineMaterie: 'Origine degli ingredienti e delle materie prime',
  caratteristiche: 'Struttura e caratteristiche chimico-fisiche',
  trasformazione: 'Trasformazione',
  confezionamento: 'Confezionamento ed etichettatura',
  distribuzione: 'Conservazione e distribuzione',
  criteri: 'Criteri microbiologici o chimici applicabili',
  usoPrevisto: 'Uso previsto',
  consumatori: 'Consumatori destinatari (anche gruppi vulnerabili)',
};
const DATA: Record<string, string> = {
  scadenza: 'da consumarsi entro',
  tmc: 'da consumarsi preferibilmente entro',
  tmc_mese: 'da consumarsi preferibilmente entro la fine del mese',
};

const daCompilare = '<em>da compilare</em>';
const valore = (v: string | null) => (v ? escapa(v) : daCompilare);

export function pdfSchedeProdotto(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiSchedeProdottoPdf,
  generatoIl: Date,
) {
  const titolo =
    d.prodotti.length === 1 ? `Scheda prodotto — ${d.prodotti[0]?.nome ?? ''}` : 'Schede prodotto';
  const schede = d.prodotti
    .map((p) => {
      const e = p.etichetta;
      const durata =
        e?.giorniDurata !== null && e?.giorniDurata !== undefined
          ? `${String(e.giorniDurata)} giorni${e.tipoData ? ` (${DATA[e.tipoData] ?? ''})` : ''}`
          : null;
      const righe: [string, string][] = [
        [TITOLI.origineMaterie, valore(p.campi.origineMaterie)],
        ['Composizione', p.ingredienti.length > 0 ? escapa(p.ingredienti.join(', ')) : daCompilare],
        [
          'Allergeni (Reg. UE 1169/2011, All. II)',
          `${p.contiene.length > 0 ? escapa(p.contiene.join(', ')) : p.completo ? 'nessuno dichiarato' : 'dati incompleti'}${
            p.tracce.length > 0 ? ` · può contenere tracce di ${escapa(p.tracce.join(', '))}` : ''
          }`,
        ],
        [TITOLI.caratteristiche, valore(p.campi.caratteristiche)],
        [TITOLI.trasformazione, valore(p.campi.trasformazione)],
        [TITOLI.confezionamento, valore(p.campi.confezionamento)],
        [TITOLI.distribuzione, valore(p.campi.distribuzione ?? e?.conservazione ?? null)],
        ['Durata (dall’etichetta)', valore(durata)],
        ['Istruzioni per l’uso (dall’etichetta)', valore(e?.istruzioniUso ?? null)],
        [TITOLI.criteri, valore(p.campi.criteri)],
        [TITOLI.usoPrevisto, valore(p.campi.usoPrevisto)],
        [TITOLI.consumatori, valore(p.campi.consumatori)],
      ];
      return `<section class="scheda"><h2>${escapa(p.nome)}</h2>
<table><tbody>
${righe.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('\n')}
</tbody></table>
<p class="nota">${p.aggiornatoIl ? `Scheda aggiornata il ${escapa(new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'Europe/Rome' }).format(new Date(p.aggiornatoIl)))}.` : 'Scheda non ancora compilata.'}</p></section>`;
    })
    .join('\n');
  const corpo = `<style>
  section.scheda { break-inside: avoid; margin-bottom: 12pt; }
  section.scheda th { text-align: left; width: 35%; vertical-align: top; }
</style>
<h1>${escapa(titolo)}</h1>
<p>Descrizione del prodotto finito e uso previsto (Comunicazione della Commissione 2022/C 355/01, Allegato II, punti 4.2 e 4.3). Composizione e allergeni dalle ricette; durata e istruzioni dall’etichetta del prodotto.</p>
${d.prodotti.length === 0 ? '<p>Nessun prodotto.</p>' : schede}
<p class="nota">Contenuti scritti e calcolati dai dati dell’azienda: da verificare prima dell’uso nel piano e nel manuale.</p>`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
