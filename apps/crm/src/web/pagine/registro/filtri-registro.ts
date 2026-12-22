/**
 * Che cosa si guarda nel registro (contratto di F-348). Nell'indirizzo solo identificativi, giorni e
 * valori da elenchi chiusi: il nome dell'azienda o dell'operatore arriva sempre dalla risposta.
 */
import { leggiId } from '../../identificativo.js';
import { giorniTra } from '../clienti/testi-riga.js';

export const GRUPPI = [
  'accessi',
  'sicurezza',
  'consultazioni',
  'modifiche',
  'esportazioni',
  'comandi',
  'sistema',
] as const;
export type Gruppo = (typeof GRUPPI)[number];

/** Il periodo più lungo che il servizio accetta, estremi compresi. */
export const GIORNI_MASSIMI = 366;

export interface FiltriRegistro {
  gruppo?: Gruppo;
  /** Id dell'operatore. */
  chi?: string;
  dal?: string;
  al?: string;
  /** Id dell'azienda: ci si arriva dalla sua scheda. */
  azienda?: string;
  /** Senza le letture che la pagina ha rifatto da sola (F-358). Se manca si vedono tutte. */
  automatiche?: 'nascondi';
}

/** Un giorno che esiste davvero, `AAAA-MM-GG`. */
export function leggiGiorno(valore: unknown): string | undefined {
  if (typeof valore !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valore)) return undefined;
  const istante = Date.parse(`${valore}T00:00:00Z`);
  if (Number.isNaN(istante)) return undefined;
  return new Date(istante).toISOString().slice(0, 10) === valore ? valore : undefined;
}

export type ErrorePeriodo = 'incompleto' | 'rovesciato' | 'lungo';

/** Che cosa non va in un periodo: o tutte e due le date o nessuna, in ordine, entro il limite. */
export function errorePeriodo(
  dal: string | undefined,
  al: string | undefined,
): ErrorePeriodo | null {
  if (dal === undefined && al === undefined) return null;
  if (dal === undefined || al === undefined) return 'incompleto';
  const giorni = giorniTra(dal, al) + 1;
  if (giorni < 1) return 'rovesciato';
  return giorni > GIORNI_MASSIMI ? 'lungo' : null;
}

/** Legge i parametri dell'indirizzo: ciò che non è ammesso sparisce. */
export function leggiFiltri(grezzi: Record<string, unknown>): FiltriRegistro {
  const gruppo = GRUPPI.find((g) => g === grezzi.gruppo);
  const chi = leggiId(grezzi.chi);
  const azienda = leggiId(grezzi.azienda);
  const dal = leggiGiorno(grezzi.dal);
  const al = leggiGiorno(grezzi.al);
  return {
    ...(gruppo ? { gruppo } : {}),
    ...(chi ? { chi } : {}),
    ...(dal && al && errorePeriodo(dal, al) === null ? { dal, al } : {}),
    ...(azienda ? { azienda } : {}),
    ...(grezzi.automatiche === 'nascondi' ? { automatiche: 'nascondi' } : {}),
  };
}
