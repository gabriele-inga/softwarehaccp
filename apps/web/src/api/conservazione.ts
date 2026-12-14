/** F-106: durate di conservazione per categoria e report dei dati oltre il periodo. */
import { schemaConservazione, type ModificaConservazione } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const percorso = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/conservazione`;
const chiave = (tenantId: string) => ['t', tenantId, 'conservazione'] as const;

export function queryConservazione(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(percorso(tenantId), schemaConservazione, signal),
  });
}

export function useSalvaConservazione(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (corpo: ModificaConservazione) =>
      api.put(percorso(tenantId), corpo, schemaConservazione),
    onSuccess: (dati) => {
      queryClient.setQueryData(chiave(tenantId), dati);
    },
  });
}
