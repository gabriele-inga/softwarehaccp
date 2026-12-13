/**
 * F-237: da dove il visualizzatore prende un file. L'URL si chiede solo all'apertura (anteprima)
 * o al clic su "Scarica": nessun URL firmato pre-caricato, nessuno scaricamento automatico.
 */
import { urlIspettore } from '../../api/accesso-ispettore.js';
import { BASE_API, erroreDaRisposta } from '../../api/client.js';
import { ErroreApi } from '../../api/errori.js';
import { urlFile } from '../../api/file.js';

export interface SorgenteFile {
  /** Nome mostrato nel titolo del visualizzatore. */
  nome: string;
  /** URL da cui leggere il contenuto (fetch): mai aperto come pagina né scaricato. */
  urlAnteprima: () => Promise<string>;
  /** URL di scaricamento (`Content-Disposition: attachment`), chiesto al clic su "Scarica". */
  urlScaricamento: () => Promise<string>;
}

/** File caricato dell'azienda (`/t/:t/file/:id/download`, stessi permessi e isolamento). */
export function sorgenteFile(tenantId: string, fileId: string, nome: string): SorgenteFile {
  return {
    nome,
    urlAnteprima: () => urlFile(tenantId, fileId, 'anteprima'),
    urlScaricamento: () => urlFile(tenantId, fileId, 'scarica'),
  };
}

/** File della vista dell'organo di controllo (token del link nell'header, F-172). */
export function sorgenteIspettore(
  token: string,
  cosa: { fileId: string } | 'pacchetto',
  nome: string,
): SorgenteFile {
  return {
    nome,
    urlAnteprima: async () => (await urlIspettore(token, cosa, 'anteprima')).url,
    urlScaricamento: async () => (await urlIspettore(token, cosa, 'scarica')).url,
  };
}

/**
 * URL già noto o da rileggere (export del worker, planimetria) oppure percorso dell'api della
 * stessa origine (`/t/…/audit.csv`): la stessa richiesta per vedere e per scaricare.
 */
export function sorgenteUrl(nome: string, url: string | (() => Promise<string>)): SorgenteFile {
  const leggi = typeof url === 'string' ? () => Promise.resolve(url) : url;
  return { nome, urlAnteprima: leggi, urlScaricamento: leggi };
}

/** URL appena riletto (es. da una query); assente ⇒ 404 (file non più disponibile). */
export function urlPresente(url: string | null | undefined): string {
  if (!url) throw new ErroreApi(404, 'NON_TROVATO', 'File non disponibile');
  return url;
}

/** Percorso di una rotta dell'api (`/t/…`) come URL della stessa origine. */
export const urlApi = (percorso: string) => `${BASE_API}${percorso}`;

export interface Contenuto {
  dati: ArrayBuffer;
  contentType: string | null;
}

/** Legge il contenuto con fetch: il `Content-Disposition: attachment` qui non scarica nulla. */
export async function leggiContenuto(url: string, segnale: AbortSignal): Promise<Contenuto> {
  let risposta: Response;
  try {
    risposta = await fetch(url, { credentials: 'same-origin', signal: segnale });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ErroreApi(0, 'RETE', 'Connessione non disponibile');
  }
  if (!risposta.ok) throw await erroreDaRisposta(risposta);
  return { dati: await risposta.arrayBuffer(), contentType: risposta.headers.get('content-type') };
}

/**
 * Scaricamento esplicito: un collegamento temporaneo verso l'URL (la risposta è un allegato,
 * quindi la pagina resta dov'è). `download` vuoto: nome dal `Content-Disposition` del server.
 */
export function avviaScaricamento(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  a.rel = 'noopener';
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
}
