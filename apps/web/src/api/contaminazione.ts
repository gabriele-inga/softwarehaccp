/** F-321 (corsia B): matrice della contaminazione crociata della sede. */
import {
  schemaContaminazione,
  schemaElencoContaminazioni,
  type DatiContaminazione,
  type ModificaContaminazione,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/contaminazioni`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'contaminazioni'] as const;

export function queryContaminazioni(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaElencoContaminazioni, signal),
  });
}

export function useSalvaContaminazione(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...dati
    }: (DatiContaminazione | ModificaContaminazione) & { id: string | null }) =>
      id
        ? api.patch(
            `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`,
            dati,
            schemaContaminazione,
          )
        : api.post(base(tenantId, sedeId), dati, schemaContaminazione),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}
