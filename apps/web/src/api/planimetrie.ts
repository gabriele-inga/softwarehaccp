/** F-226: planimetrie dei locali della sede (attrezzature, punti, note e flussi). */
import {
  schemaElencoPlanimetrie,
  schemaPlanimetriaLocale,
  type SalvaPlanimetria,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'planimetrie'] as const;

export function queryPlanimetrie(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}/planimetrie`, schemaElencoPlanimetrie, signal),
    // Gli URL firmati delle immagini valgono 5 minuti.
    staleTime: 4 * 60_000,
  });
}

export function useSalvaPlanimetria(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ localeId, dati }: { localeId: string; dati: SalvaPlanimetria }) =>
      api.put(
        `${base(tenantId, sedeId)}/locali/${encodeURIComponent(localeId)}/planimetria`,
        dati,
        schemaPlanimetriaLocale,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}
