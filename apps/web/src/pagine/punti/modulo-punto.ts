/**
 * F-137: conversione tra i valori del modulo (testo) e limiti/frequenza dell'api. Numeri con la
 * virgola italiana; campi vuoti = nessun limite. Nessun valore precompilato.
 */
import {
  interoTra,
  leggiNumero as leggiNumeroItaliano,
  type CampoModello,
  type Frequenza,
  type LimitiPunto,
} from '@haccp/shared';

/**
 * "3,5" ⇒ 3.5; "" ⇒ undefined; testo non numerico ⇒ NaN. F-400: stesso lettore di tutta l'app
 * (punto delle migliaia, «1e3» rifiutato).
 */
export function leggiNumero(testo: string): number | undefined {
  const l = leggiNumeroItaliano(testo);
  if (!l.ok) return Number.NaN;
  return l.valore ?? undefined;
}

export const scriviNumero = (n: number | undefined) =>
  n === undefined ? '' : String(n).replace('.', ',');

export interface StatoLimite {
  min: string;
  max: string;
  atteso: '' | 'si' | 'no';
  ammessi: string[];
}

export function statoLimiti(campi: readonly CampoModello[], limiti: LimitiPunto) {
  return Object.fromEntries(
    campi.map((c) => {
      const l = limiti[c.chiave] as Record<string, unknown> | undefined;
      const stato: StatoLimite = {
        min: scriviNumero(typeof l?.['min'] === 'number' ? l['min'] : undefined),
        max: scriviNumero(typeof l?.['max'] === 'number' ? l['max'] : undefined),
        atteso: l?.['atteso'] === true ? 'si' : l?.['atteso'] === false ? 'no' : '',
        ammessi: Array.isArray(l?.['ammessi']) ? (l['ammessi'] as string[]) : [],
      };
      return [c.chiave, stato];
    }),
  );
}

/** Limiti dal modulo; `errori` per chiave del campo se un numero non è valido. */
export function limitiDaStato(
  campi: readonly CampoModello[],
  stato: Record<string, StatoLimite>,
): { limiti: LimitiPunto; errori: Record<string, string> } {
  const limiti: LimitiPunto = {};
  const errori: Record<string, string> = {};
  for (const c of campi) {
    const s = stato[c.chiave];
    if (!s) continue;
    if (c.tipo === 'numero') {
      const min = leggiNumero(s.min);
      const max = leggiNumero(s.max);
      if (Number.isNaN(min) || Number.isNaN(max)) {
        errori[c.chiave] = 'numeroNonValido';
      } else if (min !== undefined || max !== undefined) {
        limiti[c.chiave] = {
          ...(min === undefined ? {} : { min }),
          ...(max === undefined ? {} : { max }),
        };
      }
    } else if (c.tipo === 'si_no' && s.atteso !== '') {
      limiti[c.chiave] = { atteso: s.atteso === 'si' };
    } else if (
      (c.tipo === 'scelta_singola' || c.tipo === 'scelta_multipla') &&
      s.ammessi.length > 0
    ) {
      limiti[c.chiave] = { ammessi: s.ammessi };
    }
  }
  return { limiti, errori };
}

export interface StatoFrequenza {
  tipo: '' | 'a_evento' | 'ricorrente';
  periodo: 'giornaliera' | 'settimanale' | 'mensile';
  orari: string;
  giorniSettimana: number[];
  giorniMese: string;
  finestraMinuti: string;
}

export function statoFrequenza(f: Frequenza | null): StatoFrequenza {
  if (!f) {
    return {
      tipo: '',
      periodo: 'giornaliera',
      orari: '',
      giorniSettimana: [],
      giorniMese: '',
      finestraMinuti: '',
    };
  }
  if (f.tipo === 'a_evento') return { ...statoFrequenza(null), tipo: 'a_evento' };
  return {
    tipo: 'ricorrente',
    periodo: f.periodo,
    orari: f.orari.join(', '),
    giorniSettimana: f.giorniSettimana ?? [],
    giorniMese: (f.giorniMese ?? []).join(', '),
    finestraMinuti: String(f.finestraMinuti),
  };
}

/** Frequenza dal modulo (`null` se non definita) oppure la chiave dell'errore. */
export function frequenzaDaStato(
  s: StatoFrequenza,
): { frequenza: Frequenza | null } | { errore: string } {
  if (s.tipo === '') return { frequenza: null };
  if (s.tipo === 'a_evento') return { frequenza: { tipo: 'a_evento' } };
  const orari = s.orari
    .split(/[,\s]+/)
    .map((o) => o.trim())
    .filter(Boolean)
    // F-400 (collaudo «Nuovo cliente»): «18.30» con il punto vale come «18:30».
    .map((o) => o.replace(/^(\d{1,2})[.](\d\d)$/, '$1:$2'))
    .map((o) => (/^\d:\d\d$/.test(o) ? `0${o}` : o));
  if (orari.length === 0 || !orari.every((o) => /^([01]\d|2[0-3]):[0-5]\d$/.test(o))) {
    return { errore: 'orariNonValidi' };
  }
  // F-408: interi letti con il lettore unico dei numeri («1e3» rifiutato).
  const finestra = interoTra(s.finestraMinuti, 1, 1440);
  if (finestra === null) return { errore: 'finestraNonValida' };
  const giorniMese = s.giorniMese
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((g) => interoTra(g, 1, 31) ?? Number.NaN);
  if (s.periodo === 'settimanale' && s.giorniSettimana.length === 0)
    return { errore: 'giorniNonValidi' };
  if (
    s.periodo === 'mensile' &&
    (giorniMese.length === 0 || !giorniMese.every((g) => Number.isInteger(g) && g >= 1 && g <= 31))
  ) {
    return { errore: 'giorniNonValidi' };
  }
  return {
    frequenza: {
      tipo: 'ricorrente',
      periodo: s.periodo,
      orari: [...new Set(orari)],
      ...(s.periodo === 'settimanale' ? { giorniSettimana: [...s.giorniSettimana].sort() } : {}),
      ...(s.periodo === 'mensile'
        ? { giorniMese: [...new Set(giorniMese)].sort((a, b) => a - b) }
        : {}),
      finestraMinuti: finestra,
    },
  };
}
