/** F-097: calendario attività della sede. */
import { schemaCalendario, type TipoEventoCalendario } from '@haccp/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryCalendario(
  tenantId: string,
  sedeId: string,
  dal: string,
  al: string,
  tipi: readonly TipoEventoCalendario[],
) {
  const q = new URLSearchParams({ dal, al });
  if (tipi.length > 0) q.set('tipi', tipi.join(','));
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'calendario', dal, al, tipi.join(',')] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/calendario?${q.toString()}`,
        schemaCalendario,
        signal,
      ),
    placeholderData: keepPreviousData,
  });
}
