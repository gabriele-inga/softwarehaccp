/** TanStack Query: client con gestione uniforme degli errori e query condivise tra le pagine. */
import { schemaAzienda, schemaContesto, schemaRispostaMe } from '@haccp/shared';
import { MutationCache, QueryCache, QueryClient, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';
import { ErroreApi, mappaErrore, ritentabile } from './errori.js';

const TENTATIVI_MASSIMI = 2;

export interface OpzioniQueryClient {
  /** Chiamata a ogni 401 di sessione (query o mutazione): porta alla pagina di accesso. */
  suNonAutenticato: () => void;
}

export function creaQueryClient({ suNonAutenticato }: OpzioniQueryClient): QueryClient {
  const suErrore = (errore: unknown) => {
    if (mappaErrore(errore).azione === 'accesso') suNonAutenticato();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: suErrore }),
    mutationCache: new MutationCache({ onError: suErrore }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Un 4xx non cambia riprovando: si ritenta solo su rete assente ed errori del server.
        retry: (tentativi, errore) => tentativi < TENTATIVI_MASSIMI && ritentabile(errore),
      },
      // Le mutazioni non si ripetono da sole: il rischio è una doppia registrazione.
      mutations: { retry: false },
    },
  });
}

export const chiaviQuery = {
  me: ['me'] as const,
  /** Sotto `me`: invalidare `me` aggiorna anche questa. */
  sessione: ['me', 'sessione'] as const,
  contesto: (tenantId: string) => ['t', tenantId, 'contesto'] as const,
  azienda: (tenantId: string) => ['t', tenantId, 'azienda'] as const,
};

/** Utente della sessione e membership attive. */
export const queryMe = queryOptions({
  queryKey: chiaviQuery.me,
  queryFn: ({ signal }) => api.get('/me', schemaRispostaMe, signal),
});

/**
 * Utente della sessione, se c'è (F-129): senza sessione restituisce `null` invece di un 401,
 * così chi la usa (es. la shell) non porta alla pagina di accesso.
 */
export const querySessione = queryOptions({
  queryKey: chiaviQuery.sessione,
  queryFn: async ({ signal }) => {
    try {
      return await api.get('/me', schemaRispostaMe, signal);
    } catch (e) {
      if (e instanceof ErroreApi && e.stato === 401) return null;
      throw e;
    }
  },
  retry: false,
});

/** Ruolo, sedi e permessi effettivi nell'azienda `tenantId`. */
export function queryContesto(tenantId: string) {
  return queryOptions({
    queryKey: chiaviQuery.contesto(tenantId),
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/contesto`, schemaContesto, signal),
  });
}

/** F-017: anagrafica dell'azienda. */
export function queryAzienda(tenantId: string) {
  return queryOptions({
    queryKey: chiaviQuery.azienda(tenantId),
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/azienda`, schemaAzienda, signal),
  });
}
