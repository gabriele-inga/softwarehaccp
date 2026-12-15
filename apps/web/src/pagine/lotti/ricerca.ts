/**
 * F-270: ricerca e filtri degli elenchi di «Produzione e lotti» nell'URL, come registri e non
 * conformità (F-266): tornando indietro da una scheda si ritrova lo stesso elenco.
 */
import { STATI_LOTTO_PRODUZIONE, type StatoLottoProduzione } from '@haccp/shared';

export interface RicercaPreparazioni {
  cerca?: string;
}

export interface RicercaLotti {
  cerca?: string;
  /** Anche i lotti segnati esauriti; senza, solo quelli in giacenza. */
  esauriti?: true;
}

export interface RicercaLottiProduzione {
  cerca?: string;
  stato?: StatoLottoProduzione;
}

/** Il testo scritto a mano nell'URL può arrivare come numero (`?cerca=145`). */
function testo(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

const conCerca = (v: unknown): { cerca?: string } => {
  const cerca = testo(v);
  return cerca.trim() ? { cerca } : {};
};

export function ricercaPreparazioni(r: Record<string, unknown>): RicercaPreparazioni {
  return conCerca(r['cerca']);
}

export function ricercaLotti(r: Record<string, unknown>): RicercaLotti {
  return { ...conCerca(r['cerca']), ...(r['esauriti'] === true ? { esauriti: true } : {}) };
}

export function ricercaLottiProduzione(r: Record<string, unknown>): RicercaLottiProduzione {
  const stato = STATI_LOTTO_PRODUZIONE.find((s) => s === r['stato']);
  return { ...conCerca(r['cerca']), ...(stato ? { stato } : {}) };
}

/** Testo da confrontare: minuscolo e senza accenti. */
const semplice = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Ricerca sull'elenco già scaricato: tutte le parole devono comparire in almeno uno dei campi,
 * senza badare a maiuscole e accenti.
 */
export function contiene(cerca: string, campi: readonly (string | null | undefined)[]): boolean {
  const pagliaio = semplice(campi.filter(Boolean).join(' '));
  return semplice(cerca)
    .split(/\s+/)
    .every((parola) => pagliaio.includes(parola));
}
