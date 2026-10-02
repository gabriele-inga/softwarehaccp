/** F-065: riferimenti normativi e collegamenti. */
import {
  schemaElencoRiferimenti,
  schemaRiferimento,
  type Collegamenti,
  type DatiRiferimento,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/riferimenti`;
const chiave = (tenantId: string) => ['t', tenantId, 'riferimenti'] as const;

export function queryRiferimenti(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(base(tenantId), schemaElencoRiferimenti, signal),
  });
}

/** Riferimenti collegati a un'entità (es. un modello di registro). */
export function queryCollegamenti(tenantId: string, entitaTipo: string, entitaId: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'collegamenti', entitaTipo, entitaId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId)}/collegamenti?entitaTipo=${encodeURIComponent(entitaTipo)}&entitaId=${encodeURIComponent(entitaId)}`,
        schemaElencoRiferimenti,
        signal,
      ),
  });
}

export function useSalvaRiferimento(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dati }: DatiRiferimento & { id?: string }) =>
      id
        ? api.patch(`${base(tenantId)}/${encodeURIComponent(id)}`, dati, schemaRiferimento)
        : api.post(base(tenantId), dati, schemaRiferimento),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

export function useEliminaRiferimento(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`${base(tenantId)}/${encodeURIComponent(id)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

export function useCollegaRiferimenti(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: Collegamenti) =>
      api.put(`${base(tenantId)}/collegamenti`, dati, schemaElencoRiferimenti),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}
