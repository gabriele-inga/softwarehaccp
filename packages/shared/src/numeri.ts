/**
 * F-400 (collaudo B-03, B-18): lettura dei numeri scritti all'italiana, unica per tutta l'app.
 * Virgola decimale, punto delle migliaia («1.250,00»), segno meno; niente notazione scientifica
 * («1e3» è rifiutato, non diventa 13). Un testo non valido è un errore con il suo motivo, mai un
 * valore perso o cambiato in silenzio.
 */

/** Motivo per cui un testo non è un numero accettabile. */
export type ErroreNumero =
  'formato' | 'esponente' | 'incompleto' | 'decimali' | 'negativo' | 'zero' | 'troppoGrande';

export type LetturaNumero =
  { ok: true; valore: number | null } | { ok: false; errore: ErroreNumero; decimali?: number };

export interface OpzioniNumero {
  /** Decimali ammessi: con più cifre dopo la virgola è un errore (nessun arrotondamento). */
  decimali?: number;
  /** Ammessi i numeri negativi (predefinito: sì). */
  negativi?: boolean;
  /** Ammesso lo zero (predefinito: sì). */
  zero?: boolean;
  /** Valore assoluto massimo (limite tecnico del campo). */
  massimo?: number;
}

/** Gruppi di tre cifre separati dal punto delle migliaia: «1.000», «12.500.000». */
const MIGLIAIA = /^\d{1,3}(\.\d{3})+$/;

/**
 * Legge un numero scritto da una persona. Vuoto ⇒ `valore: null`. Regole:
 * - «4,5» e «4.5» sono 4,5 (la tastiera fisica ha il punto);
 * - «1.000» e «1.250,00» usano il punto delle migliaia (1000 e 1250);
 * - «4,» vale 4, «,5» vale 0,5; «-» da solo è incompleto;
 * - «1e3», più virgole, punti fuori posto o lettere sono errori.
 */
export function leggiNumero(testo: string, opzioni: OpzioniNumero = {}): LetturaNumero {
  const t = testo.replace(/[\s\u00a0\u202f]/g, '').replace(/[−–]/g, '-');
  if (t === '') return { ok: true, valore: null };
  if (/[eE]/.test(t)) return { ok: false, errore: 'esponente' };
  const segno = t.startsWith('-') ? -1 : 1;
  const corpo = t.replace(/^[-+]/, '');
  if (corpo === '' || corpo === ',' || corpo === '.') return { ok: false, errore: 'incompleto' };
  if (/[^\d.,]/.test(corpo)) return { ok: false, errore: 'formato' };

  let intera: string;
  let decimale = '';
  const virgole = corpo.split(',').length - 1;
  if (virgole > 1) return { ok: false, errore: 'formato' };
  if (virgole === 1) {
    const [i = '', d = ''] = corpo.split(',');
    if (i.includes('.') && !MIGLIAIA.test(i)) return { ok: false, errore: 'formato' };
    if (d.includes('.')) return { ok: false, errore: 'formato' };
    intera = i.replace(/\./g, '');
    decimale = d;
  } else if (corpo.includes('.')) {
    if (MIGLIAIA.test(corpo)) intera = corpo.replace(/\./g, '');
    else {
      const parti = corpo.split('.');
      if (parti.length > 2) return { ok: false, errore: 'formato' };
      intera = parti[0] ?? '';
      decimale = parti[1] ?? '';
    }
  } else intera = corpo;

  if (intera === '' && decimale === '') return { ok: false, errore: 'incompleto' };
  const significativi = decimale.replace(/0+$/, '');
  if (opzioni.decimali !== undefined && significativi.length > opzioni.decimali)
    return { ok: false, errore: 'decimali', decimali: opzioni.decimali };
  const valore = segno * Number(`${intera || '0'}.${decimale || '0'}`);
  if (!Number.isFinite(valore)) return { ok: false, errore: 'formato' };
  if (opzioni.negativi === false && valore < 0) return { ok: false, errore: 'negativo' };
  if (opzioni.zero === false && valore === 0) return { ok: false, errore: 'zero' };
  if (opzioni.massimo !== undefined && Math.abs(valore) > opzioni.massimo)
    return { ok: false, errore: 'troppoGrande' };
  // «-0» resta 0.
  return { ok: true, valore: valore === 0 ? 0 : valore };
}

/** Numero o `null` se vuoto; `NaN` se il testo non è valido (così non passa per un valore). */
export function numeroOppureNull(testo: string, opzioni: OpzioniNumero = {}): number | null {
  const l = leggiNumero(testo, opzioni);
  return l.ok ? l.valore : Number.NaN;
}

/** Testo italiano di un numero per un campo modificabile (virgola, senza punto delle migliaia). */
export const testoNumero = (n: number | null, decimali = 4) =>
  n === null
    ? ''
    : n.toLocaleString('it-IT', { maximumFractionDigits: decimali, useGrouping: false });

/**
 * F-408: numero intero scritto da una persona tra `minimo` e `massimo` (compresi), letto con
 * `leggiNumero` («1.000» = 1000, «1e3» rifiutato); `null` se vuoto, non valido o fuori intervallo.
 */
export function interoTra(testo: string, minimo: number, massimo: number): number | null {
  const l = leggiNumero(testo, { decimali: 0 });
  if (!l.ok || l.valore === null) return null;
  return l.valore >= minimo && l.valore <= massimo ? l.valore : null;
}
