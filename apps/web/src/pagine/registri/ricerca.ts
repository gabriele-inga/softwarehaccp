/**
 * F-266: filtri dello storico dei registri nell'URL (parametri di ricerca della rotta), così
 * «indietro» del browser dopo aver aperto una registrazione, i collegamenti e il ricaricamento
 * riportano allo stesso elenco. Dal cruscotto si arriva già con `?esito=non_conforme` (F-072).
 */
import { ESITI, type Esito, type FiltriStorico } from '@haccp/shared';

export interface RicercaRegistri {
  /** Id del punto di controllo. */
  punto?: string;
  esito?: Esito;
  /** Giorni locali `AAAA-MM-GG`, estremi compresi. */
  dal?: string;
  al?: string;
  /** Solo gli inserimenti tardivi. */
  tardive?: true;
  /** Solo le registrazioni fatte senza connessione. */
  offline?: true;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GIORNO = /^\d{4}-\d{2}-\d{2}$/;

const giorno = (v: unknown): string | undefined =>
  typeof v === 'string' && GIORNO.test(v) ? v : undefined;
const acceso = (v: unknown): boolean => v === true || v === 'true';

/** Toglie i filtri vuoti, in un ordine fisso (lo stesso dei campi sulla pagina). */
export function filtriPuliti(f: {
  punto?: string | undefined;
  esito?: Esito | undefined;
  dal?: string | undefined;
  al?: string | undefined;
  tardive?: boolean | undefined;
  offline?: boolean | undefined;
}): RicercaRegistri {
  return {
    ...(f.punto ? { punto: f.punto } : {}),
    ...(f.esito ? { esito: f.esito } : {}),
    ...(f.dal ? { dal: f.dal } : {}),
    ...(f.al ? { al: f.al } : {}),
    ...(f.tardive ? { tardive: true as const } : {}),
    ...(f.offline ? { offline: true as const } : {}),
  };
}

/** `validateSearch` della rotta: tiene solo i valori riconosciuti. */
export function ricercaRegistri(search: Record<string, unknown>): RicercaRegistri {
  const punto = search['punto'];
  return filtriPuliti({
    punto: typeof punto === 'string' && UUID.test(punto) ? punto : undefined,
    esito: ESITI.find((e) => e === search['esito']),
    dal: giorno(search['dal']),
    al: giorno(search['al']),
    tardive: acceso(search['tardive']),
    offline: acceso(search['offline']),
  });
}

/** I filtri come li vuole l'API dello storico (le caselle sono testo `true`). */
export function filtriStorico(r: RicercaRegistri): Omit<FiltriStorico, 'cursore' | 'limite'> {
  return {
    ...(r.punto ? { punto: r.punto } : {}),
    ...(r.esito ? { esito: r.esito } : {}),
    ...(r.dal ? { dal: r.dal } : {}),
    ...(r.al ? { al: r.al } : {}),
    ...(r.tardive ? { tardive: 'true' } : {}),
    ...(r.offline ? { offline: 'true' } : {}),
  };
}

/** Vero se c'è almeno un filtro: l'elenco vuoto è «nessun risultato», non «archivio vuoto». */
export const conFiltri = (r: RicercaRegistri): boolean => Object.keys(r).length > 0;
