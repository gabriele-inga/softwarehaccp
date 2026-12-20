/** TanStack Query: client con gestione uniforme della sessione finita e query condivise. */
import { MutationCache, QueryCache, QueryClient, queryOptions } from '@tanstack/react-query';
import { chiamate } from './chiamate.js';
import { eNonAutenticato, ritentabile } from './errori.js';

const TENTATIVI_MASSIMI = 2;

/** Ogni quanto la pagina chiede al servizio quanto manca alla scadenza (non rinnova niente). */
export const INTERVALLO_CONTROLLO_SESSIONE_MS = 60_000;

/**
 * Le chiamate segnate così rispondono 401 per un motivo loro (codice sbagliato all'accesso):
 * non vogliono dire «sessione finita» e non devono riportare alla pagina di accesso.
 */
export const SENZA_RITORNO_ALL_ACCESSO = { senzaRitornoAllAccesso: true } as const;

export interface OpzioniQueryClient {
  /** Chiamata a ogni 401 di una rotta protetta: porta alla pagina di accesso. */
  suSessioneFinita: () => void;
}

export function creaQueryClient({ suSessioneFinita }: OpzioniQueryClient): QueryClient {
  const suErrore = (errore: unknown, meta: Record<string, unknown> | undefined) => {
    if (eNonAutenticato(errore) && !meta?.senzaRitornoAllAccesso) suSessioneFinita();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: (e, query) => suErrore(e, query.meta) }),
    mutationCache: new MutationCache({
      onError: (e, _variabili, _contesto, mutazione) => suErrore(e, mutazione.meta),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Un 4xx non cambia riprovando: si ritenta solo su rete assente ed errori del servizio.
        retry: (tentativi, errore) => tentativi < TENTATIVI_MASSIMI && ritentabile(errore),
        // Niente dati dei clienti lasciati in memoria più del necessario.
        gcTime: 5 * 60_000,
      },
      // Le modifiche non si ripetono da sole.
      mutations: { retry: false },
    },
  });
}

export const chiaviQuery = {
  sessione: ['sessione'] as const,
  sessioni: ['sessioni'] as const,
};

/**
 * Chi è dentro e quanto manca alla scadenza. Si richiede da sola ogni minuto e quando si torna
 * sulla scheda: il servizio non la conta come attività (§10.1), quindi non tiene aperta la sessione.
 */
export const querySessione = queryOptions({
  queryKey: chiaviQuery.sessione,
  queryFn: ({ signal }) => chiamate.sessione(signal),
  staleTime: 0,
  refetchInterval: INTERVALLO_CONTROLLO_SESSIONE_MS,
  refetchOnWindowFocus: true,
});

export const querySessioni = queryOptions({
  queryKey: chiaviQuery.sessioni,
  queryFn: ({ signal }) => chiamate.sessioni(signal),
});
