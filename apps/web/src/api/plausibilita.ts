/** F-407: intervalli «valore poco plausibile» dell'azienda (esempi di F-400 dove mancano). */
import {
  intervalliDaVoci,
  schemaPlausibilita,
  type IntervalliPlausibilita,
  type ModificaPlausibilita,
} from '@haccp/shared';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const percorso = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/plausibilita`;
const chiave = (tenantId: string) => ['t', tenantId, 'plausibilita'] as const;

export function queryPlausibilita(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(percorso(tenantId), schemaPlausibilita, signal),
    // Cambiano di rado: non si richiedono a ogni pagina aperta.
    staleTime: 10 * 60_000,
  });
}

/** Intervalli in uso per il controllo: quelli di esempio finché non arrivano (o senza rete). */
export function useIntervalliPlausibilita(tenantId: string): IntervalliPlausibilita {
  const q = useQuery(queryPlausibilita(tenantId));
  return intervalliDaVoci(q.data);
}

export function useSalvaPlausibilita(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (corpo: ModificaPlausibilita) =>
      api.put(percorso(tenantId), corpo, schemaPlausibilita),
    onSuccess: (dati) => {
      queryClient.setQueryData(chiave(tenantId), dati);
    },
  });
}
