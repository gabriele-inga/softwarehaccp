/** Prodotti di pulizia e sanificazione dell'azienda (F-225, corsia B). */
import {
  schemaElencoProdottiPulizia,
  schemaProdottoPulizia,
  type ModificaProdottoPulizia,
  type NuovoProdottoPulizia,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/prodotti-pulizia`;

export function queryProdottiPulizia(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'prodotti-pulizia'] as const,
    queryFn: ({ signal }) => api.get(base(tenantId), schemaElencoProdottiPulizia, signal),
  });
}

/** Il piano pulizie mostra i dati del prodotto: si rilegge tutto il tenant. */
export function useProdottiPulizia(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  return {
    crea: useMutation({
      mutationFn: (d: NuovoProdottoPulizia) => api.post(base(tenantId), d, schemaProdottoPulizia),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: ModificaProdottoPulizia & { id: string }) =>
        api.patch(`${base(tenantId)}/${encodeURIComponent(id)}`, d, schemaProdottoPulizia),
      onSuccess: aggiorna,
    }),
  };
}
