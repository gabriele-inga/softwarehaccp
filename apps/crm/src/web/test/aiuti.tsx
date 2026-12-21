/** Aiuti delle prove delle pagine: app montata in memoria e servizio finto al posto di `fetch`. */
import { cleanup, configure, render, screen } from '@testing-library/react';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, vi } from 'vitest';
import { App, creaApp } from '../App.js';

// Sotto carico (tutti i pacchetti in parallelo) il primo disegno può superare il secondo predefinito.
configure({ asyncUtilTimeout: 5000 });

// jsdom non implementa lo scorrimento (il router lo ripristina a ogni navigazione).
window.scrollTo = () => undefined;

export interface RispostaFinta {
  stato?: number;
  corpo?: unknown;
  intestazioni?: Record<string, string>;
}

export interface ChiamataVista {
  metodo: string;
  percorso: string;
  corpo: unknown;
  intestazioni: Record<string, string>;
}

type Risponditore = RispostaFinta | ((chiamata: ChiamataVista) => RispostaFinta);

/** Una sessione valida e lontana dalla scadenza. */
export const SESSIONE = {
  operatore: { id: 'op-1', nome: 'Operatore Uno' },
  scadenze: { inattivitaTraSecondi: 1800, assolutaTraSecondi: 43_200 },
  riepilogoCalcolatoIl: null,
  riepilogoVecchio: false,
  avvisoAccessoFallito: false,
  codiciRecuperoRimasti: 10,
};

export const NON_AUTENTICATO: RispostaFinta = {
  stato: 401,
  corpo: { errore: { codice: 'NON_AUTENTICATO', messaggio: 'Accesso richiesto' } },
};

/**
 * Sostituisce `fetch` con un servizio finto. Le chiavi sono «METODO /api/percorso»; una rotta non
 * prevista risponde 500 e resta nell'elenco delle chiamate, così la prova se ne accorge.
 */
export function servizioFinto(rotte: Record<string, Risponditore>) {
  const chiamate: ChiamataVista[] = [];
  const finto = vi.fn((indirizzo: RequestInfo | URL, opzioni: RequestInit = {}) => {
    const chiamata: ChiamataVista = {
      metodo: opzioni.method ?? 'GET',
      percorso: typeof indirizzo === 'string' ? indirizzo : indirizzo.toString(),
      corpo: typeof opzioni.body === 'string' ? (JSON.parse(opzioni.body) as unknown) : undefined,
      intestazioni: { ...(opzioni.headers as Record<string, string> | undefined) },
    };
    chiamate.push(chiamata);
    const trovata = rotte[`${chiamata.metodo} ${chiamata.percorso}`];
    const risposta: RispostaFinta =
      typeof trovata === 'function'
        ? trovata(chiamata)
        : (trovata ?? { stato: 500, corpo: { errore: { codice: 'ROTTA_NON_PREVISTA' } } });
    const stato = risposta.stato ?? 200;
    return Promise.resolve(
      new Response(stato === 204 ? null : JSON.stringify(risposta.corpo ?? {}), {
        status: stato,
        headers: { 'content-type': 'application/json', ...risposta.intestazioni },
      }),
    );
  });
  vi.stubGlobal('fetch', finto);
  return {
    chiamate,
    /** Le chiamate a una rotta, nell'ordine in cui sono arrivate. */
    verso: (chiave: string) => chiamate.filter((c) => `${c.metodo} ${c.percorso}` === chiave),
    /** Cambia o aggiunge una risposta a prova in corso. */
    imposta: (chiave: string, risposta: Risponditore) => {
      rotte[chiave] = risposta;
    },
  };
}

/** Monta l'app sul percorso dato, con la cronologia in memoria. */
export function apri(percorso: string) {
  const app = creaApp(createMemoryHistory({ initialEntries: [percorso] }));
  return { ...app, ...render(<App {...app} />) };
}

/**
 * I controlli sullo schermo senza l'altezza minima da telefono (48 px, `min-h-tocco`). jsdom non
 * misura: si guarda la classe; la misura vera la fa la prova end-to-end.
 */
export function controlliBassi(): string[] {
  return (
    screen
      .getAllByRole('button')
      // La barra laterale c'è solo su computer.
      .filter((b) => !b.closest('[data-testid="barra-laterale"]'))
      .filter((b) => !b.classList.contains('min-h-tocco'))
      .map((b) => b.textContent)
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});
