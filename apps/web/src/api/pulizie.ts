/** F-041: piano pulizie della sede. */
import {
  schemaPianoPulizie,
  schemaStoricoPulizie,
  schemaVocePulizie,
  type FiltriStoricoPulizie,
  type ModificaVocePulizie,
  type NuovaVocePulizie,
} from '@haccp/shared';
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/piano-pulizie`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'piano-pulizie'] as const;

export function queryPianoPulizie(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaPianoPulizie, signal),
  });
}

export function useNuovaVocePulizie(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NuovaVocePulizie) =>
      api.post(base(tenantId, sedeId), dati, schemaVocePulizie),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** F-155: modifica superficie, locale, prodotto o metodo; il punto collegato si aggiorna. */
export function useModificaVocePulizie(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dati }: ModificaVocePulizie & { id: string }) =>
      api.patch(`${base(tenantId, sedeId)}/${encodeURIComponent(id)}`, dati, schemaVocePulizie),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** F-173: storico delle esecuzioni (pulizie e sanificazioni) con filtri, a pagine. */
export function queryStoricoPulizie(
  tenantId: string,
  sedeId: string,
  filtri: Omit<FiltriStoricoPulizie, 'cursore' | 'limite'>,
) {
  return infiniteQueryOptions({
    queryKey: [...chiave(tenantId, sedeId), 'storico', filtri] as const,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) => {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(filtri))
        if (v !== undefined && v !== '') q.set(k, String(v));
      if (pageParam) q.set('cursore', pageParam);
      const qs = q.toString();
      return api.get(
        `${base(tenantId, sedeId)}/storico${qs ? `?${qs}` : ''}`,
        schemaStoricoPulizie,
        signal,
      );
    },
    getNextPageParam: (ultima) => ultima.cursore,
  });
}
