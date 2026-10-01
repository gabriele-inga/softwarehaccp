/** F-041: piano pulizie della sede. */
import {
  schemaPianoPulizie,
  schemaVocePulizie,
  type ModificaVocePulizie,
  type NuovaVocePulizie,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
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
