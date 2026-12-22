/**
 * Client HTTP del servizio del CRM (`/api`, stessa origine): cookie di sessione, intestazione
 * anti-CSRF, corpo JSON e ogni fallimento trasformato in `ErroreApi` (docs/12-crm.md §4).
 */
import * as z from 'zod/mini';
import { ErroreApi } from './errori.js';

export const BASE_API = '/api';

/** Richiesta dal servizio su ogni modifica (S-25); sulle letture è innocua. */
export const INTESTAZIONE_ANTI_CSRF = { nome: 'x-requested-with', valore: 'crm' } as const;

/**
 * La lettura la rifà la pagina da sola: il servizio non rinnova la sessione e lo scrive nel
 * registro (F-358). Un gesto di chi usa il CRM non la manda mai.
 */
export const INTESTAZIONE_AUTOMATICA = { nome: 'x-crm-automatica', valore: '1' } as const;

const schemaErrore = z.object({ errore: z.object({ codice: z.string() }) });

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Come si fa una lettura. `automatica` si accende solo in `aggiornamento.ts`. */
export interface Lettura {
  segnale?: AbortSignal | undefined;
  automatica?: true | undefined;
}

export interface OpzioniRichiesta<T> extends Lettura {
  metodo?: Metodo;
  corpo?: unknown;
  /** Schema della risposta: se c'è, la risposta viene validata. */
  schema?: z.ZodMiniType<T>;
}

function secondiDiAttesa(risposta: Response): number | undefined {
  const grezzo = risposta.headers.get('retry-after');
  if (grezzo === null) return undefined;
  const secondi = Number(grezzo);
  return Number.isFinite(secondi) && secondi >= 0 ? secondi : undefined;
}

async function erroreDaRisposta(risposta: Response): Promise<ErroreApi> {
  let corpo: unknown = null;
  try {
    corpo = await risposta.json();
  } catch {
    // Corpo assente o non JSON: resta l'errore generico dello stato.
  }
  const letto = schemaErrore.safeParse(corpo);
  return new ErroreApi(
    risposta.status,
    letto.success ? letto.data.errore.codice : 'SCONOSCIUTO',
    secondiDiAttesa(risposta),
  );
}

/** Manda la richiesta; ogni risposta non riuscita diventa un `ErroreApi`. */
async function manda(
  percorso: string,
  { metodo = 'GET', corpo, segnale, automatica }: Omit<OpzioniRichiesta<unknown>, 'schema'>,
  accetta: string,
): Promise<Response> {
  const headers: Record<string, string> = {
    accept: accetta,
    [INTESTAZIONE_ANTI_CSRF.nome]: INTESTAZIONE_ANTI_CSRF.valore,
    ...(automatica ? { [INTESTAZIONE_AUTOMATICA.nome]: INTESTAZIONE_AUTOMATICA.valore } : {}),
  };
  // Le modifiche hanno sempre un corpo JSON, anche vuoto: il servizio lo richiede (S-25).
  const conCorpo = metodo !== 'GET';
  if (conCorpo) headers['content-type'] = 'application/json';

  let risposta: Response;
  try {
    risposta = await fetch(`${BASE_API}${percorso}`, {
      method: metodo,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      ...(conCorpo ? { body: JSON.stringify(corpo ?? {}) } : {}),
      ...(segnale ? { signal: segnale } : {}),
    });
  } catch (e) {
    // L'annullamento (una query non più necessaria) non è un errore da mostrare.
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ErroreApi(0, 'RETE');
  }

  if (!risposta.ok) throw await erroreDaRisposta(risposta);
  return risposta;
}

/** Una chiamata che risponde con un file (l'esportazione): il contenuto resta in memoria. */
export async function richiestaFile(percorso: string, corpo: unknown): Promise<Blob> {
  const risposta = await manda(percorso, { metodo: 'POST', corpo }, 'text/csv, application/json');
  return risposta.blob();
}

/** Esegue una chiamata al servizio. 204 ⇒ `undefined`. */
export async function richiesta<T = undefined>(
  percorso: string,
  { schema, ...opzioni }: OpzioniRichiesta<T> = {},
): Promise<T> {
  const risposta = await manda(percorso, opzioni, 'application/json');
  if (risposta.status === 204 || !schema) return undefined as T;
  const dati: unknown = await risposta.json();
  const letto = schema.safeParse(dati);
  if (!letto.success) throw new ErroreApi(risposta.status, 'RISPOSTA_INATTESA');
  return letto.data;
}
