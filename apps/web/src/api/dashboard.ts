/** F-072: cruscotto della sede. */
import {
  schemaAndamento,
  schemaDashboard,
  schemaDashboardSedi,
  type GranularitaAndamento,
  type PeriodoDashboard,
} from '@haccp/shared';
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

/** F-074: andamento storico della sede. */
export function queryAndamento(
  tenantId: string,
  sedeId: string,
  granularita: GranularitaAndamento,
) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'dashboard', 'andamento', granularita] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/dashboard/andamento?granularita=${granularita}`,
        schemaAndamento,
        signal,
      ),
    placeholderData: keepPreviousData,
  });
}

/** F-075: cruscotto aggregato per sede. */
export function queryDashboardSedi(tenantId: string, periodo: PeriodoDashboard) {
  return queryOptions({
    queryKey: ['t', tenantId, 'dashboard', 'sedi', periodo] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/dashboard/sedi?periodo=${periodo}`,
        schemaDashboardSedi,
        signal,
      ),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}
