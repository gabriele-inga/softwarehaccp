/**
 * F-270: ricerca e filtri degli elenchi semplici nell'URL (impostazioni, Strumenti di misura,
 * Analisi, Audit interni, Procedure…): tornando indietro da una scheda si ritrova lo stesso
 * elenco. Lo stato è un testo: ogni pagina accetta solo quelli che conosce.
 */
import { useState } from 'react';

export interface RicercaElenco {
  cerca?: string;
  /** La voce scelta nel menu dei filtri (stato, tipo, ruolo, registro…). */
  stato?: string;
  /** La casella accanto ai filtri («Anche disattivati», «Solo da completare»…). */
  casella?: true;
}

/** Filtri da cambiare: un testo vuoto e una casella spenta li tolgono dall'URL. */
export interface FiltriDaCambiare {
  cerca?: string;
  stato?: string;
  casella?: boolean;
}

/** Il testo scritto a mano nell'URL può arrivare come numero (`?cerca=145`). */
const testo = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';

export function ricercaElenco(r: Record<string, unknown>): RicercaElenco {
  const cerca = testo(r['cerca']);
  const stato = testo(r['stato']);
  return {
    ...(cerca.trim() ? { cerca } : {}),
    ...(stato ? { stato } : {}),
    ...(r['casella'] === true ? { casella: true } : {}),
  };
}

/**
 * Filtri in uno stato locale, per rispondere subito, che a ogni cambio riscrivono l'URL.
 * `scrivi` è di solito `(search) => void navigate({ search, replace: true })`.
 */
export function useRicercaElenco(
  iniziale: RicercaElenco,
  scrivi: (ricerca: RicercaElenco) => void,
): { cerca: string; stato: string; casella: boolean; cambia: (nuovi: FiltriDaCambiare) => void } {
  const [filtri, setFiltri] = useState(iniziale);
  return {
    cerca: filtri.cerca ?? '',
    stato: filtri.stato ?? '',
    casella: filtri.casella ?? false,
    cambia: (nuovi) => {
      const puliti = ricercaElenco({ ...filtri, ...nuovi });
      setFiltri(puliti);
      scrivi(puliti);
    },
  };
}
