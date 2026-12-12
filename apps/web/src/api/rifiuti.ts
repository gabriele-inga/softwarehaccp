/** Contenitori dei rifiuti della sede (F-224, corsia B). */
import {
  schemaContenitoreRifiuti,
  schemaElencoContenitoriRifiuti,
  type ModificaContenitoreRifiuti,
  type NuovoContenitoreRifiuti,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/rifiuti`;

export function queryRifiuti(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'rifiuti'] as const,
    queryFn: ({ signal }) =>
      api.get(base(tenantId, sedeId), schemaElencoContenitoriRifiuti, signal),
  });
}

/** Un contenitore nuovo crea un punto di controllo: si rilegge tutto il tenant («Oggi», punti). */
export function useRifiuti(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  return {
    crea: useMutation({
      mutationFn: (d: NuovoContenitoreRifiuti) =>
        api.post(base(tenantId, sedeId), d, schemaContenitoreRifiuti),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: ModificaContenitoreRifiuti & { id: string }) =>
        api.patch(
          `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`,
          d,
          schemaContenitoreRifiuti,
        ),
      onSuccess: aggiorna,
    }),
  };
}
