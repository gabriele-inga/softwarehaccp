/** Filtri della pagina Promemoria nell'indirizzo, gruppi per scadenza e frasi delle date. */
import type { Promemoria } from '../../api/lavoro.js';
import { lavoro } from '../../i18n/lavoro.js';
import { leggiId } from '../../identificativo.js';
import { giorniTra, giorno } from '../clienti/testi-riga.js';

const t = lavoro.promemoria;

/** Nell'indirizzo solo un valore fisso e l'identificativo di un operatore: mai nomi o titoli. */
export interface FiltriPagina {
  vista?: 'fatti';
  chi?: string;
}

export function leggiFiltriPromemoria(ricerca: Record<string, unknown>): FiltriPagina {
  const chi = leggiId(ricerca.chi);
  return { ...(ricerca.vista === 'fatti' ? { vista: 'fatti' } : {}), ...(chi ? { chi } : {}) };
}

export const GRUPPI_PROMEMORIA = ['scaduti', 'oggi', 'prossimi', 'piuAvanti'] as const;
export type GruppoPromemoria = (typeof GRUPPI_PROMEMORIA)[number];
const GIORNI_PROSSIMI = 7;

/** Come le viste del servizio: «prossimi» va da domani a 7 giorni. `oggi` lo dice il servizio. */
export function gruppoDi(scadenza: string, oggi: string): GruppoPromemoria {
  const tra = giorniTra(oggi, scadenza);
  if (tra < 0) return 'scaduti';
  if (tra === 0) return 'oggi';
  return tra <= GIORNI_PROSSIMI ? 'prossimi' : 'piuAvanti';
}

/** I gruppi con qualcosa dentro, dal più urgente. L'ordine nei gruppi è quello del servizio. */
export function perGruppo(
  promemoria: readonly Promemoria[],
  oggi: string,
): { gruppo: GruppoPromemoria; voci: Promemoria[] }[] {
  return GRUPPI_PROMEMORIA.map((gruppo) => ({
    gruppo,
    voci: promemoria.filter((p) => gruppoDi(p.scadenza, oggi) === gruppo),
  })).filter(({ voci }) => voci.length > 0);
}

export function quandoScade(scadenza: string, oggi: string): string {
  const tra = giorniTra(oggi, scadenza);
  if (tra < 0) return t.scaduto(-tra, giorno(scadenza));
  if (tra === 0) return t.perOggi;
  return tra === 1 ? t.domani : t.per(giorno(scadenza));
}
