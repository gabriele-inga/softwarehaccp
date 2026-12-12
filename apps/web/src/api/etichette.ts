/** Etichetta UE di prodotto (F-304, corsia B). */
import {
  schemaEtichettaProdotto,
  type DatiEtichettaInput,
  type StampaEtichetta,
} from '@haccp/shared';
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
// Sotto la chiave delle ricette: si aggiorna quando cambia una composizione.
const chiave = (tenantId: string, id: string) =>
  ['t', tenantId, 'ricette', 'etichetta', id] as const;

export function queryEtichetta(tenantId: string, id: string, stampa: StampaEtichetta) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(stampa))
    if (v !== null && v !== undefined) q.set(k, String(v));
  const s = q.toString();
  return queryOptions({
    queryKey: [...chiave(tenantId, id), s] as const,
    // Cambiando i parametri di stampa resta visibile l'anteprima precedente (il modulo non si smonta).
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta${s ? `?${s}` : ''}`,
        schemaEtichettaProdotto,
        signal,
      ),
  });
}

export function useSalvaEtichetta(tenantId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiEtichettaInput) =>
      api.put(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta`,
        d,
        schemaEtichettaProdotto,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, id) }),
  });
}
