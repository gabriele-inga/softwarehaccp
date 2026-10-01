/** F-042: planimetria del controllo infestanti della sede. */
import { schemaPlanimetria, schemaPlanimetriaLettura } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const percorso = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/infestanti/planimetria`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'planimetria-infestanti'] as const;

export function queryPlanimetria(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(percorso(tenantId, sedeId), schemaPlanimetriaLettura, signal),
    // L'URL firmato vale 5 minuti.
    staleTime: 4 * 60_000,
  });
}

export function useImpostaPlanimetria(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string | null) =>
      api.put(percorso(tenantId, sedeId), { fileId }, schemaPlanimetria),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}
