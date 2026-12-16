/**
 * F-270: ricerca e filtri degli elenchi di «Produzione e lotti» nell'URL, come registri e non
 * conformità (F-266): tornando indietro da una scheda si ritrova lo stesso elenco.
 */
import {
  PERIODI_RAPIDI_STATISTICHE,
  STATI_LOTTO_PRODUZIONE,
  TIPI_RICHIAMO,
  TIPI_STATISTICHE,
  type PeriodoRapidoStatistiche,
  type StatoLottoProduzione,
  type TipoRichiamo,
  type TipoStatistica,
} from '@haccp/shared';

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

export interface RicercaSpedizioni {
  cerca?: string;
  /** Id del cliente. */
  cliente?: string;
  /** Giorni locali `AAAA-MM-GG`, estremi compresi. */
  dal?: string;
  al?: string;
}

export interface RicercaClientiSpedizioni {
  cerca?: string;
  /** Anche i clienti disattivati. */
  disattivati?: true;
}

export interface RicercaDdt {
  /** Numero del documento, anche parziale. */
  cerca?: string;
  dal?: string;
  al?: string;
}

export interface RicercaMateriePrime {
  cerca?: string;
  /** Anche le materie prime disattivate. */
  disattivate?: true;
}

/** Elenchi ristretti del food cost; senza, tutti i prodotti. */
export const MOSTRA_FOOD_COST = ['incompleti', 'sottoObiettivo'] as const;

export interface RicercaFoodCost {
  cerca?: string;
  mostra?: (typeof MOSTRA_FOOD_COST)[number];
}

export interface RicercaRichiami {
  cerca?: string;
  tipo?: TipoRichiamo;
}

/** Statistiche: il periodo è uno di quelli rapidi oppure due date, mai entrambi. */
export interface RicercaStatistiche {
  tipo?: TipoStatistica;
  periodo?: PeriodoRapidoStatistiche;
  dal?: string;
  al?: string;
}

/** Tracciabilità: la ricerca fatta oppure la voce aperta. */
export interface RicercaTracciabilita {
  cerca?: string;
  lotto?: string;
  preparazione?: string;
}

/** Tracciabilità fino ai clienti: la ricerca fatta oppure il lotto aperto. */
export interface RicercaRichiamo {
  cerca?: string;
  lotto?: string;
  produzione?: string;
}

/** Il testo scritto a mano nell'URL può arrivare come numero (`?cerca=145`). */
function testo(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

const conCerca = (v: unknown): { cerca?: string } => {
  const cerca = testo(v);
  return cerca.trim() ? { cerca } : {};
};

const GIORNO = /^\d{4}-\d{2}-\d{2}$/;
const giorni = (r: Record<string, unknown>): { dal?: string; al?: string } => {
  const [dal, al] = [testo(r['dal']), testo(r['al'])];
  return { ...(GIORNO.test(dal) ? { dal } : {}), ...(GIORNO.test(al) ? { al } : {}) };
};
/** Solo un id ben formato: il resto dell'URL scritto a mano si ignora. */
const id = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);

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

export function ricercaSpedizioni(r: Record<string, unknown>): RicercaSpedizioni {
  const cliente = id(r['cliente']);
  return { ...conCerca(r['cerca']), ...(cliente ? { cliente } : {}), ...giorni(r) };
}

export function ricercaClientiSpedizioni(r: Record<string, unknown>): RicercaClientiSpedizioni {
  return { ...conCerca(r['cerca']), ...(r['disattivati'] === true ? { disattivati: true } : {}) };
}

export function ricercaDdt(r: Record<string, unknown>): RicercaDdt {
  return { ...conCerca(r['cerca']), ...giorni(r) };
}

export function ricercaMateriePrime(r: Record<string, unknown>): RicercaMateriePrime {
  return { ...conCerca(r['cerca']), ...(r['disattivate'] === true ? { disattivate: true } : {}) };
}

export function ricercaFoodCost(r: Record<string, unknown>): RicercaFoodCost {
  const mostra = MOSTRA_FOOD_COST.find((m) => m === r['mostra']);
  return { ...conCerca(r['cerca']), ...(mostra ? { mostra } : {}) };
}

export function ricercaRichiami(r: Record<string, unknown>): RicercaRichiami {
  const tipo = TIPI_RICHIAMO.find((x) => x === r['tipo']);
  return { ...conCerca(r['cerca']), ...(tipo ? { tipo } : {}) };
}

export function ricercaStatistiche(r: Record<string, unknown>): RicercaStatistiche {
  const tipo = TIPI_STATISTICHE.find((x) => x === r['tipo']);
  const periodo = PERIODI_RAPIDI_STATISTICHE.find((x) => x === r['periodo']);
  return { ...(tipo ? { tipo } : {}), ...(periodo ? { periodo } : giorni(r)) };
}

export function ricercaTracciabilita(r: Record<string, unknown>): RicercaTracciabilita {
  const [lotto, preparazione] = [id(r['lotto']), id(r['preparazione'])];
  return {
    ...conCerca(r['cerca']),
    ...(lotto ? { lotto } : {}),
    ...(preparazione ? { preparazione } : {}),
  };
}

export function ricercaRichiamo(r: Record<string, unknown>): RicercaRichiamo {
  const [lotto, produzione] = [id(r['lotto']), id(r['produzione'])];
  return {
    ...conCerca(r['cerca']),
    ...(lotto ? { lotto } : {}),
    ...(produzione ? { produzione } : {}),
  };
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
