/**
 * Ricerca per nome negli alimenti della banca dati (F-293): tutte le parole cercate devono
 * trovarsi nel nome, come parola intera, come inizio di parola o con uno o due errori di
 * battitura («pomodori», «mozarella», «parmiggiano»). Le soglie sono tecniche, non normative.
 */
import { FONTI_BANCA_DATI, testoRicerca, type AlimentoBancaDati } from '@haccp/shared';

export interface Voce {
  alimento: AlimentoBancaDati;
  /** Parole del nome pubblicato. */
  nome: string[];
  /** Parole di sinonimi o nome nell'altra lingua. */
  altro: string[];
}

export function voce(alimento: AlimentoBancaDati): Voce {
  const parole = (s: string | null) =>
    testoRicerca(s ?? '')
      .split(' ')
      .filter(Boolean);
  return { alimento, nome: parole(alimento.nome), altro: parole(alimento.altroNome) };
}

/** Parole che non distinguono un alimento: si ignorano se la ricerca ne ha altre. */
const VUOTE = new Set(['di', 'da', 'del', 'della', 'dello', 'dei', 'al', 'alla', 'allo', 'con']);
const VUOTE_ELISE = /^(d|l|all|dell|nell|sull)$/;

/** Errori ammessi per lunghezza della parola cercata (parole corte: nessuno). */
export const erroriAmmessi = (lunghezza: number) => (lunghezza >= 8 ? 2 : lunghezza >= 4 ? 1 : 0);

/**
 * Distanza di modifica (inserimenti, cancellazioni, sostituzioni, scambio di due lettere vicine)
 * tra `a` e `b`, oppure `max + 1` appena la supera.
 */
export function distanza(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prima: number[] = [];
  let riga = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nuova = [i];
    let minimo = i;
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min((riga[j] ?? 0) + 1, (nuova[j - 1] ?? 0) + 1, (riga[j - 1] ?? 0) + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, (prima[j - 2] ?? 0) + 1);
      nuova.push(v);
      if (v < minimo) minimo = v;
    }
    if (minimo > max) return max + 1;
    prima = riga;
    riga = nuova;
  }
  return riga[b.length] ?? max + 1;
}

const VOCALE_FINALE = /[aeio]$/;
/** Stessa parola con un'altra vocale finale: singolare e plurale («pomodori», «uova»). */
const stessaRadice = (a: string, b: string) =>
  a.length === b.length &&
  a.length >= 4 &&
  VOCALE_FINALE.test(a) &&
  VOCALE_FINALE.test(b) &&
  a.slice(0, -1) === b.slice(0, -1);

/**
 * 0 parola intera, 0,5 singolare/plurale, 1 inizio di parola, 2 + errori se simile; `null` se
 * non corrisponde.
 */
function confronta(cercata: string, parola: string): number | null {
  if (parola === cercata) return 0;
  if (stessaRadice(cercata, parola)) return 0.5;
  if (parola.startsWith(cercata)) return 1;
  const max = erroriAmmessi(cercata.length);
  if (max === 0 || parola[0] !== cercata[0]) return null;
  // Anche contro l'inizio della parola: «mozare» trova «mozzarella».
  const d = Math.min(
    distanza(cercata, parola, max),
    parola.length > cercata.length ? distanza(cercata, parola.slice(0, cercata.length), max) : 99,
  );
  return d <= max ? 2 + d : null;
}

function punteggio(cercate: string[], v: Voce): number | null {
  let totale = 0;
  for (const c of cercate) {
    let migliore: number | null = null;
    v.nome.forEach((p, i) => {
      const k = confronta(c, p);
      // A parità, meglio se la parola è la prima del nome («burro» → «Burro da cucina»).
      const valore = k === null ? null : k + (i === 0 ? 0 : 0.75);
      if (valore !== null && (migliore === null || valore < migliore)) migliore = valore;
    });
    for (const p of v.altro) {
      const k = confronta(c, p);
      if (k !== null && (migliore === null || k + 0.9 < migliore)) migliore = k + 0.9;
    }
    if (migliore === null) return null;
    totale += migliore;
  }
  return totale;
}

/** Alimenti in ordine di somiglianza; a parità prima la fonte con i nomi italiani e i nomi corti. */
export function cercaVoci(q: string, voci: readonly Voce[]): AlimentoBancaDati[] {
  const tutte = testoRicerca(q).split(' ').filter(Boolean);
  const utili = tutte.filter((p) => !VUOTE.has(p) && !VUOTE_ELISE.test(p));
  const cercate = utili.length > 0 ? utili : tutte;
  if (cercate.length === 0) return [];
  const trovati: { a: AlimentoBancaDati; p: number }[] = [];
  for (const v of voci) {
    const p = punteggio(cercate, v);
    if (p !== null) trovati.push({ a: v.alimento, p });
  }
  const fonte = (a: AlimentoBancaDati) => FONTI_BANCA_DATI.indexOf(a.fonte);
  trovati.sort(
    (x, y) =>
      x.p - y.p ||
      fonte(x.a) - fonte(y.a) ||
      x.a.nome.length - y.a.nome.length ||
      x.a.nome.localeCompare(y.a.nome, 'it'),
  );
  return trovati.map((t) => t.a);
}
