/** F-067: regole di notifica. */
import { schemaElencoRegole, schemaRegola, type DatiRegola } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/regole-notifica`;
const chiave = (tenantId: string) => ['t', tenantId, 'regole-notifica'] as const;

export function queryRegole(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(base(tenantId), schemaElencoRegole, signal),
  });
}

export function useRegole(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    salva: useMutation({
      mutationFn: (d: DatiRegola) => api.put(base(tenantId), d, schemaRegola),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base(tenantId)}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
  };
}
