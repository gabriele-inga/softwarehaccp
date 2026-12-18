/** F-038: fornitori (anagrafica semplice). */
import { schemaElencoFornitori, schemaFornitore, type DatiFornitore } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'fornitori'] as const;

export function queryFornitori(tenantId: string, filtri: { q?: string; tutti?: boolean }) {
  return queryOptions({
    queryKey: [...chiave(tenantId), filtri] as const,
    queryFn: ({ signal }) => {
      const q = new URLSearchParams();
      if (filtri.q) q.set('q', filtri.q);
      if (filtri.tutti) q.set('tutti', 'true');
      const qs = q.toString();
      return api.get(
        `${t(tenantId)}/fornitori${qs ? `?${qs}` : ''}`,
        schemaElencoFornitori,
        signal,
      );
    },
  });
}

/** F-280: indirizzo del CSV dei fornitori (si apre nel visualizzatore). */
export const urlCsvFornitori = (tenantId: string) => `/api/v1${t(tenantId)}/fornitori.csv`;

export function useSalvaFornitore(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dati }: DatiFornitore & { id?: string }) =>
      id
        ? api.patch(`${t(tenantId)}/fornitori/${encodeURIComponent(id)}`, dati, schemaFornitore)
        : api.post(`${t(tenantId)}/fornitori`, dati, schemaFornitore),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
  });
}
