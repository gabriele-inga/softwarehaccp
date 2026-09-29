/** TanStack Query: client con gestione uniforme degli errori e query condivise tra le pagine. */
import { schemaContesto, schemaRispostaMe } from '@haccp/shared';
import { MutationCache, QueryCache, QueryClient, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';
import { mappaErrore, ritentabile } from './errori.js';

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
  contesto: (tenantId: string) => ['t', tenantId, 'contesto'] as const,
};

/** Utente della sessione e membership attive. */
export const queryMe = queryOptions({
  queryKey: chiaviQuery.me,
  queryFn: ({ signal }) => api.get('/me', schemaRispostaMe, signal),
});

/** Ruolo, sedi e permessi effettivi nell'azienda `tenantId`. */
export function queryContesto(tenantId: string) {
  return queryOptions({
    queryKey: chiaviQuery.contesto(tenantId),
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/contesto`, schemaContesto, signal),
  });
}
