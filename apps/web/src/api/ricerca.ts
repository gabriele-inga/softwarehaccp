/** F-246: ricerca globale nel server (lotti, preparazioni, ricette, materie prime, fornitori, documenti). */
import { RICERCA_MIN_CARATTERI, schemaRisultatiRicerca } from '@haccp/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryRicerca(tenantId: string, q: string) {
  const testo = q.trim();
  return queryOptions({
    queryKey: ['t', tenantId, 'ricerca', testo] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/ricerca?q=${encodeURIComponent(testo)}`,
        schemaRisultatiRicerca,
        signal,
      ),
    enabled: testo.length >= RICERCA_MIN_CARATTERI,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  });
}
