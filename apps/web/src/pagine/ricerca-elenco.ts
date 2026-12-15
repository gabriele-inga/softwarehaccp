/**
 * F-270: ricerca e stato degli elenchi semplici nell'URL (Strumenti di misura, Analisi,
 * Attrezzature, Audit interni, Modelli di documento): tornando indietro da una scheda si ritrova
 * lo stesso elenco. Lo stato è un testo: ogni pagina accetta solo quelli che conosce.
 */
import { useState } from 'react';

export interface RicercaElenco {
  cerca?: string;
  stato?: string;
}

/** Il testo scritto a mano nell'URL può arrivare come numero (`?cerca=145`). */
const testo = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';

export function ricercaElenco(r: Record<string, unknown>): RicercaElenco {
  const cerca = testo(r['cerca']);
  const stato = testo(r['stato']);
  return { ...(cerca.trim() ? { cerca } : {}), ...(stato ? { stato } : {}) };
}

/**
 * Filtri in uno stato locale, per rispondere subito, che a ogni cambio riscrivono l'URL.
 * `scrivi` è di solito `(search) => void navigate({ search, replace: true })`.
 */
export function useRicercaElenco(
  iniziale: RicercaElenco,
  scrivi: (ricerca: RicercaElenco) => void,
): { cerca: string; stato: string; cambia: (nuovi: RicercaElenco) => void } {
  const [filtri, setFiltri] = useState(iniziale);
  return {
    cerca: filtri.cerca ?? '',
    stato: filtri.stato ?? '',
    cambia: (nuovi) => {
      const puliti = ricercaElenco({ ...filtri, ...nuovi });
      setFiltri(puliti);
      scrivi(puliti);
    },
  };
}
