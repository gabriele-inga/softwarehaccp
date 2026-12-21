/**
 * F-346: indicatore di utilizzo (docs/12-crm.md §2.3). Vale la prima regola vera, nell'ordine
 * 0–7. Funzione pura: riceve i giorni di Roma già calcolati dal database. Il testo del motivo lo
 * compone la pagina da `regola` e `numeri`.
 */
import { PASSI_AVVIO, SOGLIE } from './soglie.js';

export type LivelloIndicatore = 'buono' | 'da_seguire' | 'a_rischio';

export interface DatiIndicatore {
  /** Giorno di Roma del calcolo, `AAAA-MM-GG`. */
  oggi: string;
  stato: 'prova' | 'attivo' | 'sospeso' | 'disdetto';
  iscrittaIl: string;
  ultimoAccesso: string | null;
  operazioni7: number;
  operazioni30: number;
  /** Quanti passi di avvio sono fatti. */
  passi: number;
}

export interface Indicatore {
  /** `null` = non valutato (sospesa o disdetta). */
  livello: LivelloIndicatore | null;
  regola: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  numeri: Record<string, number>;
}

const GIORNO_MS = 86_400_000;

/** Giorni di calendario tra due date `AAAA-MM-GG`: il cambio dell'ora non conta. */
export function giorniTra(da: string, a: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${da}T00:00:00Z`)) / GIORNO_MS);
}

export function calcolaIndicatore(d: DatiIndicatore): Indicatore {
  if (d.stato === 'sospeso' || d.stato === 'disdetto') {
    return { livello: null, regola: 0, numeri: {} };
  }
  const giorniIscrizione = Math.max(0, giorniTra(d.iscrittaIl, d.oggi));
  const giorniAccesso =
    d.ultimoAccesso === null ? null : Math.max(0, giorniTra(d.ultimoAccesso, d.oggi));

  if (giorniAccesso === null && giorniIscrizione >= SOGLIE.daSeguire) {
    return { livello: 'a_rischio', regola: 1, numeri: { giorniIscrizione } };
  }
  if (giorniAccesso !== null && giorniAccesso >= SOGLIE.aRischio) {
    return { livello: 'a_rischio', regola: 2, numeri: { giorniAccesso } };
  }
  if (d.operazioni30 === 0 && giorniIscrizione >= SOGLIE.mese) {
    return { livello: 'a_rischio', regola: 3, numeri: {} };
  }
  if (giorniAccesso !== null && giorniAccesso >= SOGLIE.daSeguire) {
    return { livello: 'da_seguire', regola: 4, numeri: { giorniAccesso } };
  }
  if (d.operazioni7 === 0 && giorniIscrizione >= SOGLIE.daSeguire) {
    return { livello: 'da_seguire', regola: 5, numeri: {} };
  }
  if (d.passi < PASSI_AVVIO && giorniIscrizione <= SOGLIE.mese) {
    return { livello: 'da_seguire', regola: 6, numeri: { passi: d.passi } };
  }
  // Qui un accesso c'è sempre: senza, o scatta la regola 1 o manca la prima registrazione (6).
  return {
    livello: 'buono',
    regola: 7,
    numeri: { giorniAccesso: giorniAccesso ?? giorniIscrizione, operazioni7: d.operazioni7 },
  };
}
