/** F-076: esportazioni PDF dell'utente. */
import { schemaElencoExport, schemaExport, type RichiestaExport } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';
import { ErroreApi } from './errori.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/export`;
const chiave = (tenantId: string) => ['t', tenantId, 'export'] as const;

export function queryExport(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(base(tenantId), schemaElencoExport, signal),
    // Finché c'è un PDF in preparazione si aggiorna da solo.
    refetchInterval: (q) =>
      q.state.data?.export.some((e) => e.stato === 'in_coda' || e.stato === 'in_corso')
        ? 3000
        : false,
  });
}

export function useRichiediExport(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (r: RichiestaExport) => api.post(base(tenantId), r, schemaExport),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
  });
}

/** F-165: una esportazione, aggiornata finché il PDF è in preparazione. */
export function queryEsportazione(tenantId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), id] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId)}/${encodeURIComponent(id)}`, schemaExport, signal),
    refetchInterval: (q) =>
      q.state.data?.stato === 'in_coda' || q.state.data?.stato === 'in_corso' ? 1500 : false,
  });
}

/** F-237: URL firmato aggiornato di un'esportazione completata (per il visualizzatore). */
export async function urlEsportazione(tenantId: string, id: string): Promise<string> {
  const e = await api.get(`${base(tenantId)}/${encodeURIComponent(id)}`, schemaExport);
  if (!e.url) throw new ErroreApi(404, 'NON_TROVATO', 'Esportazione non disponibile');
  return e.url;
}
