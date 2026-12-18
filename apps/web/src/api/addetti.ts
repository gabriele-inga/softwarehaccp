/** F-019: addetti e Responsabile HACCP. */
import {
  schemaAddetto,
  schemaElencoAddetti,
  schemaResponsabileHaccp,
  type DatiAddetto,
  type NominaResponsabile,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'addetti'] as const;

export function queryAddetti(tenantId: string, tutti: boolean) {
  return queryOptions({
    queryKey: [...chiave(tenantId), tutti] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/addetti${tutti ? '?tutti=true' : ''}`, schemaElencoAddetti, signal),
  });
}

/** F-282: indirizzo del CSV degli addetti (si apre nel visualizzatore). */
export const urlCsvAddetti = (tenantId: string) => `/api/v1${t(tenantId)}/addetti.csv`;

export function useSalvaAddetto(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dati }: DatiAddetto & { id?: string }) =>
      id
        ? api.patch(`${t(tenantId)}/addetti/${encodeURIComponent(id)}`, dati, schemaAddetto)
        : api.post(`${t(tenantId)}/addetti`, dati, schemaAddetto),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
  });
}

export function useNominaResponsabile(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NominaResponsabile) =>
      api.post(`${t(tenantId)}/responsabili-haccp`, dati, schemaResponsabileHaccp),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
  });
}
