/**
 * F-266: vista e filtri dell'elenco delle non conformità nell'URL (parametri di ricerca della
 * rotta), così «indietro» del browser dopo aver aperto una non conformità, i collegamenti e il
 * ricaricamento riportano allo stesso elenco.
 */
import type { FiltriNc } from '../../api/nc.js';

export interface RicercaNc {
  /** `tutte` mostra anche le chiuse e le annullate; senza, solo quelle da gestire. */
  vista?: 'tutte';
  /** Id della gravità. */
  gravita?: string;
  /** Giorni locali `AAAA-MM-GG` di rilevazione, estremi compresi. */
  dal?: string;
  al?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GIORNO = /^\d{4}-\d{2}-\d{2}$/;
const giorno = (v: unknown): string | undefined =>
  typeof v === 'string' && GIORNO.test(v) ? v : undefined;

/** Toglie i valori vuoti, in un ordine fisso. */
export function ricercaPulita(r: {
  vista?: string | undefined;
  gravita?: string | undefined;
  dal?: string | undefined;
  al?: string | undefined;
}): RicercaNc {
  return {
    ...(r.vista === 'tutte' ? { vista: 'tutte' as const } : {}),
    ...(r.gravita ? { gravita: r.gravita } : {}),
    ...(r.dal ? { dal: r.dal } : {}),
    ...(r.al ? { al: r.al } : {}),
  };
}

/** `validateSearch` della rotta: tiene solo i valori riconosciuti. */
export function ricercaNc(search: Record<string, unknown>): RicercaNc {
  const gravita = search['gravita'];
  return ricercaPulita({
    vista: search['vista'] === 'tutte' ? 'tutte' : undefined,
    gravita: typeof gravita === 'string' && UUID.test(gravita) ? gravita : undefined,
    dal: giorno(search['dal']),
    al: giorno(search['al']),
  });
}

/** I filtri come li vuole l'API dell'elenco: senza vista si chiedono solo le attive. */
export function filtriElenco(r: RicercaNc): FiltriNc {
  return {
    stato: r.vista === 'tutte' ? '' : 'attive',
    gravita: r.gravita ?? '',
    dal: r.dal ?? '',
    al: r.al ?? '',
  };
}

/** Vero se oltre alla vista c'è almeno un filtro (gravità o periodo). */
export const conFiltri = (r: RicercaNc): boolean => Boolean(r.gravita ?? r.dal ?? r.al);
