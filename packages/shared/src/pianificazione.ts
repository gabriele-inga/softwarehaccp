/**
 * Pianificazione (F-029): dalla frequenza di un punto di controllo alle finestre in cui il
 * controllo è atteso. Orari nel fuso di riferimento (Europe/Rome) con cambio dell'ora legale:
 * un orario che non esiste (salto in avanti) slitta all'ora successiva, uno ripetuto (ritorno
 * all'ora solare) vale alla prima occorrenza.
 */
import { FUSO_ORARIO } from './fuso.js';
import { schemaFrequenza, type Frequenza } from './punti.js';

/** Giorni pianificati in anticipo (parametro tecnico, non un valore HACCP). */
export const ORIZZONTE_PIANIFICAZIONE_GIORNI = 7;

export interface Finestra {
  inizio: Date;
  fine: Date;
}

const formato = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO_ORARIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

interface Locale {
  anno: number;
  mese: number;
  giorno: number;
  ora: number;
  minuto: number;
  /** 1 = lunedì … 7 = domenica. */
  giornoSettimana: number;
}

const GIORNI = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function inLocale(d: Date): Locale {
  const p = Object.fromEntries(formato.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    anno: Number(p['year']),
    mese: Number(p['month']),
    giorno: Number(p['day']),
    ora: Number(p['hour']),
    minuto: Number(p['minute']),
    giornoSettimana: GIORNI.indexOf(p['weekday'] ?? '') + 1,
  };
}

/** Scostamento del fuso (ms) all'istante `d`. */
function scostamento(d: Date): number {
  const l = inLocale(d);
  const comeUtc = Date.UTC(l.anno, l.mese - 1, l.giorno, l.ora, l.minuto, d.getUTCSeconds());
  return comeUtc - (d.getTime() - d.getUTCMilliseconds());
}

/** Istante dell'ora locale indicata (vedi le regole per il cambio dell'ora in testa al file). */
export function istanteLocale(
  anno: number,
  mese: number,
  giorno: number,
  ora: number,
  minuto: number,
): Date {
  const utc = Date.UTC(anno, mese - 1, giorno, ora, minuto);
  // Scostamenti possibili quel giorno (diversi solo nei giorni del cambio dell'ora).
  const scostamenti = [
    ...new Set([scostamento(new Date(utc - 86_400_000)), scostamento(new Date(utc + 86_400_000))]),
  ].sort((x, y) => y - x);
  // Il maggiore per primo: un'ora ripetuta vale alla prima occorrenza.
  for (const s of scostamenti) {
    const l = inLocale(new Date(utc - s));
    if (l.ora === ora && l.minuto === minuto) return new Date(utc - s);
  }
  // Ora inesistente (salto in avanti): con lo scostamento minore cade dopo il salto.
  return new Date(utc - Math.min(...scostamenti));
}

/** Finestre della frequenza con inizio in [da, a). `a_evento` non ha finestre. */
export function finestre(frequenza: Frequenza, da: Date, a: Date): Finestra[] {
  if (frequenza.tipo === 'a_evento') return [];
  const orari = frequenza.orari.map((o) => o.split(':').map(Number) as [number, number]);
  const risultato: Finestra[] = [];
  // Si parte dal giorno locale precedente per non perdere giorni al confine tra data UTC e locale.
  const primo = inLocale(new Date(da.getTime() - 86_400_000));
  const giorno = new Date(Date.UTC(primo.anno, primo.mese - 1, primo.giorno));
  while (true) {
    const anno = giorno.getUTCFullYear();
    const mese = giorno.getUTCMonth() + 1;
    const g = giorno.getUTCDate();
    const inizioGiorno = istanteLocale(anno, mese, g, 0, 0);
    if (inizioGiorno >= a) break;
    const settimana = ((giorno.getUTCDay() + 6) % 7) + 1;
    const incluso =
      frequenza.periodo === 'giornaliera' ||
      (frequenza.periodo === 'settimanale' &&
        (frequenza.giorniSettimana ?? []).includes(settimana)) ||
      (frequenza.periodo === 'mensile' && (frequenza.giorniMese ?? []).includes(g));
    if (incluso) {
      for (const [ora, minuto] of orari) {
        const inizio = istanteLocale(anno, mese, g, ora, minuto);
        if (inizio >= da && inizio < a) {
          risultato.push({
            inizio,
            fine: new Date(inizio.getTime() + frequenza.finestraMinuti * 60_000),
          });
        }
      }
    }
    giorno.setUTCDate(giorno.getUTCDate() + 1);
  }
  return risultato.sort((x, y) => x.inizio.getTime() - y.inizio.getTime());
}

/**
 * Finestre da pianificare per un punto di controllo: quelle ancora aperte e quelle future fino
 * all'orizzonte indicato;
 * nessuna se il punto è disattivato, non configurato o a evento (Q-008: senza frequenza
 * definita dal consulente non si attende nulla).
 */
export function finestreDelPunto(
  punto: { frequenza: unknown; configurato: boolean; attivo: boolean },
  adesso: Date,
  giorni = ORIZZONTE_PIANIFICAZIONE_GIORNI,
): Finestra[] {
  if (!punto.attivo || !punto.configurato) return [];
  const f = schemaFrequenza.safeParse(punto.frequenza);
  if (!f.success) return [];
  const durata = f.data.tipo === 'ricorrente' ? f.data.finestraMinuti * 60_000 : 0;
  return finestre(
    f.data,
    new Date(adesso.getTime() - durata),
    new Date(adesso.getTime() + giorni * 86_400_000),
  ).filter((x) => x.fine > adesso);
}

/** Data locale (Europe/Rome) `YYYY-MM-DD` di un istante. */
export function dataLocale(d: Date): string {
  const l = inLocale(d);
  return `${String(l.anno)}-${String(l.mese).padStart(2, '0')}-${String(l.giorno).padStart(2, '0')}`;
}

/** F-071: ora locale (Europe/Rome, 0–23) di un istante. */
export function oraLocale(d: Date): number {
  return inLocale(d).ora % 24;
}

/** Inizio (mezzanotte locale) del giorno `YYYY-MM-DD` e del giorno successivo. */
export function giornoLocale(data: string): { inizio: Date; fine: Date } {
  const [anno, mese, giorno] = data.split('-').map(Number) as [number, number, number];
  const dopo = new Date(Date.UTC(anno, mese - 1, giorno + 1));
  return {
    inizio: istanteLocale(anno, mese, giorno, 0, 0),
    fine: istanteLocale(dopo.getUTCFullYear(), dopo.getUTCMonth() + 1, dopo.getUTCDate(), 0, 0),
  };
}
