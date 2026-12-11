/** Organigramma e responsabilità (F-227, corsia B). */
import { schemaOrganigramma } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryOrganigramma(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'organigramma'] as const,
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/organigramma`, schemaOrganigramma, signal),
  });
}
