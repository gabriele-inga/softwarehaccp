/**
 * F-270: ricerca e filtri degli elenchi di «Prodotti» nell'URL, come in «Produzione e lotti»
 * (`pagine/lotti/ricerca.ts`): tornando indietro da una scheda si ritrova lo stesso elenco. Solo
 * valori riconosciuti, sempre nello stesso ordine. Importato da `router.tsx`: resta piccolo e senza
 * componenti.
 */
import {
  TIPI_CONTAMINAZIONE,
  TIPI_RICETTA,
  type TipoContaminazione,
  type TipoRicetta,
} from '@haccp/shared';

export const STATI_RICETTA = ['in_uso', 'disattivate'] as const;
export type StatoRicetta = (typeof STATI_RICETTA)[number];

export interface RicercaRicette {
  cerca?: string;
  tipo?: TipoRicetta;
  stato?: StatoRicetta;
}
export interface RicercaSchedeMaterie {
  cerca?: string;
  /** Solo le materie prime con dati mancanti. */
  mancanti?: true;
}
export interface RicercaAllergeni {
  tipo?: TipoRicetta;
  /** Seconda scheda della pagina; senza, la matrice. */
  vista?: 'menu';
}
export interface RicercaContaminazioni {
  cerca?: string;
  tipo?: TipoContaminazione;
}
export interface RicercaGiacenze {
  cerca?: string;
  vista?: 'chiuse';
}

/** Il testo scritto a mano nell'URL può arrivare come numero (`?cerca=145`). */
const conCerca = (v: unknown): { cerca?: string } => {
  const cerca = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
  return cerca.trim() ? { cerca } : {};
};
const conTipo = (v: unknown): { tipo?: TipoRicetta } => {
  const tipo = TIPI_RICETTA.find((x) => x === v);
  return tipo ? { tipo } : {};
};

export function ricercaRicette(r: Record<string, unknown>): RicercaRicette {
  const stato = STATI_RICETTA.find((x) => x === r['stato']);
  return { ...conCerca(r['cerca']), ...conTipo(r['tipo']), ...(stato ? { stato } : {}) };
}

export function ricercaSchedeMaterie(r: Record<string, unknown>): RicercaSchedeMaterie {
  return { ...conCerca(r['cerca']), ...(r['mancanti'] === true ? { mancanti: true } : {}) };
}

export function ricercaAllergeni(r: Record<string, unknown>): RicercaAllergeni {
  return { ...conTipo(r['tipo']), ...(r['vista'] === 'menu' ? { vista: 'menu' } : {}) };
}

export function ricercaContaminazioni(r: Record<string, unknown>): RicercaContaminazioni {
  const tipo = TIPI_CONTAMINAZIONE.find((x) => x === r['tipo']);
  return { ...conCerca(r['cerca']), ...(tipo ? { tipo } : {}) };
}

export function ricercaGiacenze(r: Record<string, unknown>): RicercaGiacenze {
  return { ...conCerca(r['cerca']), ...(r['vista'] === 'chiuse' ? { vista: 'chiuse' } : {}) };
}
