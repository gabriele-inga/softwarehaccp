/** F-072: cruscotto della sede. */
import { schemaDashboard, type PeriodoDashboard } from '@haccp/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryDashboard(tenantId: string, sedeId: string, periodo: PeriodoDashboard) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'dashboard', periodo] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/dashboard?periodo=${periodo}`,
        schemaDashboard,
        signal,
      ),
    refetchInterval: 60_000,
    // Cambiando periodo i riquadri restano visibili finché arrivano i nuovi numeri.
    placeholderData: keepPreviousData,
  });
}
