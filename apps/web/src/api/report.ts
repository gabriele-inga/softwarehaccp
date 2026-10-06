/** F-099: report di confronto tra sedi e periodi. */
import { schemaConfrontoSedi, type FiltriConfronto } from '@haccp/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export const parametriConfronto = (f: FiltriConfronto) => {
  const q = new URLSearchParams({ dal: f.dal, al: f.al });
  if (f.confrontoDal && f.confrontoAl) {
    q.set('confrontoDal', f.confrontoDal);
    q.set('confrontoAl', f.confrontoAl);
  }
  return q.toString();
};

export function queryConfronto(tenantId: string, f: FiltriConfronto) {
  return queryOptions({
    queryKey: ['t', tenantId, 'report', 'confronto', f] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/report/confronto?${parametriConfronto(f)}`,
        schemaConfrontoSedi,
        signal,
      ),
    placeholderData: keepPreviousData,
  });
}
