/** F-066: centro notifiche in-app. */
import { schemaContatoreNotifiche, schemaElencoNotifiche } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/notifiche`;
const chiave = (tenantId: string) => ['t', tenantId, 'notifiche'] as const;

export function queryNotifiche(tenantId: string, soloNonLette: boolean) {
  return queryOptions({
    queryKey: [...chiave(tenantId), soloNonLette] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId)}${soloNonLette ? '?nonLette=true' : ''}`,
        schemaElencoNotifiche,
        signal,
      ),
    // Le notifiche arrivano dal job di smistamento: si ricontrolla ogni minuto.
    refetchInterval: 60_000,
  });
}

export function useSegnaLetta(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string | null) =>
      api.post(
        id ? `${base(tenantId)}/${encodeURIComponent(id)}/letta` : `${base(tenantId)}/lette`,
        undefined,
        schemaContatoreNotifiche,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
  });
}
