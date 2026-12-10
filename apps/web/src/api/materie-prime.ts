/** Schede delle materie prime (F-301, corsia B): nutrienti, allergeni, tracce, costo. */
import {
  schemaElencoSchedeMaterie,
  schemaSchedaMateria,
  type DatiSchedaMateria,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'schede-materie'] as const;

export function querySchedeMaterie(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/materie-prime/schede`, schemaElencoSchedeMaterie, signal),
  });
}

export function useSchedeMaterie(tenantId: string) {
  const queryClient = useQueryClient();
  return {
    salva: useMutation({
      mutationFn: ({ id, ...d }: DatiSchedaMateria & { id: string }) =>
        api.put(
          `${t(tenantId)}/materie-prime/${encodeURIComponent(id)}/scheda`,
          d,
          schemaSchedaMateria,
        ),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
    }),
  };
}
