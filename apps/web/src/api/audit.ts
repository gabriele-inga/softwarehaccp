/** F-081: consultazione dell'audit log. */
import { schemaElencoAudit, schemaVerificaAudit, type FiltriAudit } from '@haccp/shared';
import { infiniteQueryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export type FiltriAuditWeb = Omit<FiltriAudit, 'cursore'>;

export function parametriAudit(filtri: FiltriAuditWeb, cursore?: number | null): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filtri)) if (v !== undefined && v !== '') q.set(k, String(v));
  if (cursore) q.set('cursore', String(cursore));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function queryAudit(tenantId: string, filtri: FiltriAuditWeb) {
  return infiniteQueryOptions({
    queryKey: ['t', tenantId, 'audit', filtri] as const,
    initialPageParam: null as number | null,
    queryFn: ({ signal, pageParam }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/audit${parametriAudit(filtri, pageParam)}`,
        schemaElencoAudit,
        signal,
      ),
    getNextPageParam: (ultima) => ultima.cursore,
  });
}

export const verificaAudit = (tenantId: string) =>
  api.get(`/t/${encodeURIComponent(tenantId)}/audit/verifica`, schemaVerificaAudit);
