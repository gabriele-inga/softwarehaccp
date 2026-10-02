/** F-059: attestati di formazione. */
import { schemaAttestato, schemaElencoAttestati, type DatiAttestato } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/formazione/attestati`;
const chiave = (tenantId: string) => ['t', tenantId, 'formazione'] as const;

export function queryAttestati(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(base(tenantId), schemaElencoAttestati, signal),
  });
}

export function useNuovoAttestato(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: DatiAttestato) => api.post(base(tenantId), dati, schemaAttestato),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

export function useArchiviaAttestato(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.patch(`${base(tenantId)}/${encodeURIComponent(id)}`, { attivo: false }, schemaAttestato),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}
