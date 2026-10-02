/** F-148: modalità ispezione della sede. */
import { schemaIspezione } from '@haccp/shared';
import { keepPreviousData, queryOptions, useMutation } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/ispezione`;

export interface PeriodoIspezione {
  dal?: string | undefined;
  al?: string | undefined;
}

export function queryIspezione(tenantId: string, sedeId: string, p: PeriodoIspezione) {
  const query = new URLSearchParams();
  if (p.dal) query.set('dal', p.dal);
  if (p.al) query.set('al', p.al);
  const q = query.toString();
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'ispezione', p.dal ?? '', p.al ?? ''] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}${q ? `?${q}` : ''}`, schemaIspezione, signal),
    // Cambiando periodo resta visibile la vista precedente finché arriva la nuova.
    placeholderData: keepPreviousData,
  });
}

export function useAvvioIspezione(tenantId: string, sedeId: string) {
  return useMutation({
    mutationFn: (p: PeriodoIspezione) => api.post(`${base(tenantId, sedeId)}/avvio`, p),
  });
}
