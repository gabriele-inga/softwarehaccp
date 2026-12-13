/**
 * Scheda di un prodotto finito (F-322) come la stampano il manuale di autocontrollo (F-324,
 * capitolo «Descrizione dei prodotti») e il piano HACCP (F-330). Le voci senza dato restano
 * «da completare»: mai valori inventati. Classi CSS attese nel documento: `chiavi`, `mancante`.
 */
import { escapa } from './documento.js';

type N = string | null;

export interface ProdottoFinitoPdf {
  nome: string;
  campi: Record<
    | 'origineMaterie'
    | 'caratteristiche'
    | 'trasformazione'
    | 'confezionamento'
    | 'distribuzione'
    | 'criteri'
    | 'usoPrevisto'
    | 'consumatori',
    N
  >;
  ingredienti: string[];
  contiene: string[];
  tracce: string[];
  completo: boolean;
  etichetta: {
    tipoData: 'scadenza' | 'tmc' | 'tmc_mese' | null;
    giorniDurata: number | null;
    conservazione: N;
    istruzioniUso: N;
  } | null;
  aggiornatoIl: N;
}

const DA_COMPLETARE = '<span class="mancante">da completare</span>';
const v = (t: N | undefined) => (t && t.trim() !== '' ? escapa(t) : DA_COMPLETARE);
const t = (x: N | undefined) => (x && x.trim() !== '' ? escapa(x) : '—');

/** Stili della scheda, da includere nel documento che la ospita. */
export const STILI_PRODOTTO_FINITO = `h4 { font-size: 10pt; margin: 3mm 0 1mm; break-after: avoid; }
  .chiavi th { width: 38%; }
  .mancante { color: #991b1b; font-style: italic; }`;

const TIPI_DATA: Record<string, string> = {
  scadenza: 'da consumarsi entro',
  tmc: 'da consumarsi preferibilmente entro',
  tmc_mese: 'da consumarsi preferibilmente entro la fine del mese',
};

/** Scheda di un prodotto finito nel capitolo «Descrizione dei prodotti» (F-322). */
export function schedaProdotto(p: ProdottoFinitoPdf): string {
  const e = p.etichetta;
  const giorni = e?.giorniDurata ?? null;
  const durata =
    giorni !== null
      ? `${String(giorni)} giorni${e?.tipoData ? ` (${TIPI_DATA[e.tipoData] ?? ''})` : ''}`
      : null;
  const allergeni = `${
    p.contiene.length > 0
      ? escapa(p.contiene.join(', '))
      : p.completo
        ? 'Nessuno dichiarato'
        : DA_COMPLETARE
  }${p.tracce.length > 0 ? ` · può contenere tracce di ${escapa(p.tracce.join(', '))}` : ''}`;
  const righe: [string, string][] = [
    ['Origine delle materie prime', v(p.campi.origineMaterie)],
    ['Composizione', p.ingredienti.length > 0 ? escapa(p.ingredienti.join(', ')) : DA_COMPLETARE],
    ['Allergeni (Reg. UE 1169/2011, All. II)', allergeni],
    ['Caratteristiche', v(p.campi.caratteristiche)],
    ['Trasformazione', v(p.campi.trasformazione)],
    ['Confezionamento', v(p.campi.confezionamento)],
    ['Conservazione e distribuzione', v(p.campi.distribuzione ?? e?.conservazione ?? null)],
    ['Durata (dall’etichetta)', v(durata)],
    ['Istruzioni per l’uso', t(e?.istruzioniUso)],
    ['Criteri microbiologici o chimici', v(p.campi.criteri)],
    ['Uso previsto', v(p.campi.usoPrevisto)],
    ['Consumatori destinatari', v(p.campi.consumatori)],
  ];
  return `<h4>${escapa(p.nome)}</h4><table class="chiavi"><tbody>${righe.map(([k, x]) => `<tr><th>${escapa(k)}</th><td>${x}</td></tr>`).join('')}</tbody></table>`;
}
