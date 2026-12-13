/**
 * Client HTTP dell'API (`/api/v1`, stessa origine tramite il proxy): cookie di sessione, header
 * anti-CSRF, corpo JSON e trasformazione di ogni fallimento in `ErroreApi`.
 */
import { HEADER_ANTI_CSRF, schemaErrore } from '@haccp/shared';
import type { z } from 'zod';
import { ErroreApi } from './errori.js';

export const BASE_API = '/api/v1';

export type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface OpzioniRichiesta<T> {
  metodo?: Metodo;
  corpo?: unknown;
  /** Schema condiviso della risposta: se presente la risposta viene validata. */
  schema?: z.ZodType<T>;
  segnale?: AbortSignal;
  /** Header aggiuntivi (F-172: token del link dell'organo di controllo). */
  intestazioni?: Record<string, string>;
  /** F-210: risposta come testo (pagina HTML dell'anteprima) invece che JSON. */
  testo?: boolean;
}

/** Errore uniforme da una risposta non riuscita (anche per il visualizzatore dei file, F-237). */
export async function erroreDaRisposta(risposta: Response): Promise<ErroreApi> {
  let corpo: unknown = null;
  try {
    corpo = await risposta.json();
  } catch {
    // Corpo assente o non JSON (es. errore del proxy): resta l'errore generico dello stato.
  }
  const letto = schemaErrore.safeParse(corpo);
  return letto.success
    ? new ErroreApi(
        risposta.status,
        letto.data.errore.codice,
        letto.data.errore.messaggio,
        letto.data.errore.dettagli,
      )
    : new ErroreApi(risposta.status, 'SCONOSCIUTO', risposta.statusText);
}

/** Esegue una chiamata all'API. 204 ⇒ `undefined`. */
export async function richiesta<T = unknown>(
  percorso: string,
  { metodo = 'GET', corpo, schema, segnale, intestazioni, testo }: OpzioniRichiesta<T> = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...intestazioni,
    accept: testo ? 'text/html, application/json' : 'application/json',
    // Inviato sempre: obbligatorio sulle mutazioni, innocuo sulle letture.
    [HEADER_ANTI_CSRF.nome]: HEADER_ANTI_CSRF.valore,
  };
  if (corpo !== undefined) headers['content-type'] = 'application/json';

  let risposta: Response;
  try {
    risposta = await fetch(`${BASE_API}${percorso}`, {
      method: metodo,
      headers,
      credentials: 'same-origin',
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
      ...(segnale ? { signal: segnale } : {}),
    });
  } catch (e) {
    // L'annullamento (es. query non più necessaria) non è un errore da mostrare.
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ErroreApi(0, 'RETE', 'Connessione non disponibile');
  }

  if (!risposta.ok) throw await erroreDaRisposta(risposta);
  if (risposta.status === 204) return undefined as T;
  if (testo) return (await risposta.text()) as T;
  const dati: unknown = await risposta.json();
  return schema ? schema.parse(dati) : (dati as T);
}

export const api = {
  get: <T>(percorso: string, schema?: z.ZodType<T>, segnale?: AbortSignal) =>
    richiesta(percorso, { schema, segnale }),
  testo: (percorso: string, segnale?: AbortSignal) =>
    richiesta<string>(percorso, { segnale, testo: true }),
  post: <T>(percorso: string, corpo?: unknown, schema?: z.ZodType<T>) =>
    richiesta(percorso, { metodo: 'POST', corpo, schema }),
  put: <T>(percorso: string, corpo: unknown, schema?: z.ZodType<T>) =>
    richiesta(percorso, { metodo: 'PUT', corpo, schema }),
  patch: <T>(percorso: string, corpo: unknown, schema?: z.ZodType<T>) =>
    richiesta(percorso, { metodo: 'PATCH', corpo, schema }),
  delete: <T>(percorso: string, schema?: z.ZodType<T>) =>
    richiesta(percorso, { metodo: 'DELETE', schema }),
};
