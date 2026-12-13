/** F-207: food cost dei prodotti e parametri. */
import { schemaElencoFoodCost, schemaVoceFoodCost, type ParametriFoodCost } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/food-cost`;

export function queryFoodCost(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'food-cost'] as const,
    queryFn: ({ signal }) => api.get(base(tenantId), schemaElencoFoodCost, signal),
  });
}

export function useParametriFoodCost(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ricettaId, ...p }: ParametriFoodCost & { ricettaId: string }) =>
      api.put(`${base(tenantId)}/${encodeURIComponent(ricettaId)}`, p, schemaVoceFoodCost),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['t', tenantId, 'food-cost'] }),
  });
}
