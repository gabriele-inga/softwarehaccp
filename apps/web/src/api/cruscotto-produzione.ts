/** F-245: cruscotto di produzione e tracciabilità della sede. */
import { schemaCruscottoProduzione } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryCruscottoProduzione(tenantId: string, sedeId: string, giorni: number) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'cruscotto-produzione', giorni] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/cruscotto-produzione?giorni=${String(giorni)}`,
        schemaCruscottoProduzione,
        signal,
      ),
  });
}
