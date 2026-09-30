/** F-050…F-052: non conformità e gravità. */
import { schemaElencoGravita, type ModificaGravita } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
export const chiaviNc = {
  gravita: (tenantId: string) => ['t', tenantId, 'gravita-nc'] as const,
};

export function queryGravita(tenantId: string) {
  return queryOptions({
    queryKey: chiaviNc.gravita(tenantId),
    queryFn: ({ signal }) => api.get(`${t(tenantId)}/gravita-nc`, schemaElencoGravita, signal),
  });
}

export function useSalvaGravita(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: ModificaGravita) =>
      api.put(`${t(tenantId)}/gravita-nc`, dati, schemaElencoGravita),
    onSuccess: (dati) => {
      queryClient.setQueryData(chiaviNc.gravita(tenantId), dati);
    },
  });
}
