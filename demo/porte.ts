/**
 * Porte e cartelle dati di `pnpm demo` e degli E2E, spostabili con `HACCP_OFFSET_PORTE` per far
 * girare più copie del repo (git worktree) sullo stesso PC senza che si pestino i piedi
 * (docs/PIANO-2-SETTIMANE.md §6.3). L'offset è un multiplo di 10 da 0 a 90: con 0 (predefinito)
 * tutto resta come prima (demo 3000/5173 in `.demo/`, E2E 3100/5174/5175 in `e2e/.stato/`).
 * Con i multipli di 10 demo ed E2E di worktree diversi non si scontrano mai.
 */
export const VARIABILE_OFFSET = 'HACCP_OFFSET_PORTE';

export function offsetPorte(env: NodeJS.ProcessEnv = process.env): number {
  const grezzo = env[VARIABILE_OFFSET]?.trim();
  if (!grezzo) return 0;
  const n = Number(grezzo);
  if (!Number.isInteger(n) || n < 0 || n > 90 || n % 10 !== 0) {
    throw new Error(
      `${VARIABILE_OFFSET}=${grezzo} non valido: usa un multiplo di 10 da 0 a 90 (es. 10).`,
    );
  }
  return n;
}

/** Suffisso delle cartelle dati: '' con offset 0, altrimenti `-<offset>`. */
function suffisso(offset: number): string {
  return offset === 0 ? '' : `-${String(offset)}`;
}

export interface PorteDemo {
  api: number;
  web: number;
  /** Cartella dati relativa alla radice del repo (ignorata da git). */
  cartella: string;
}

export function porteDemo(offset = offsetPorte()): PorteDemo {
  return { api: 3000 + offset, web: 5173 + offset, cartella: `.demo${suffisso(offset)}` };
}

export interface PorteE2e {
  api: number;
  web: number;
  pronto: number;
  /** Cartella di stato relativa a `e2e/` (ignorata da git). */
  cartellaStato: string;
}

export function porteE2e(offset = offsetPorte()): PorteE2e {
  return {
    api: 3100 + offset,
    web: 5174 + offset,
    pronto: 5175 + offset,
    cartellaStato: `.stato${suffisso(offset)}`,
  };
}
