/** F-436: verbali di visita della sede. */
import { schemaElencoVerbali, schemaVerbale, type DatiVerbale } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'verbali'] as const;
const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/verbali`;
const uno = (tenantId: string, sedeId: string, id: string) =>
  `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`;

export function queryVerbali(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaElencoVerbali, signal),
  });
}

export function queryVerbale(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), id] as const,
    queryFn: ({ signal }) => api.get(uno(tenantId, sedeId, id), schemaVerbale, signal),
  });
}

export function useVerbali(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  // Anche lo scadenziario e i clienti del consulente cambiano (azioni concordate).
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  return {
    crea: useMutation({
      mutationFn: (d: DatiVerbale) => api.post(base(tenantId, sedeId), d, schemaVerbale),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: DatiVerbale & { id: string }) =>
        api.put(uno(tenantId, sedeId, id), d, schemaVerbale),
      onSuccess: aggiorna,
    }),
    chiudi: useMutation({
      mutationFn: (id: string) =>
        api.post(`${uno(tenantId, sedeId, id)}/chiudi`, {}, schemaVerbale),
      onSuccess: aggiorna,
    }),
    segna: useMutation({
      mutationFn: ({ id, azioneId, fatta }: { id: string; azioneId: string; fatta: boolean }) =>
        api.post(
          `${uno(tenantId, sedeId, id)}/azioni/${encodeURIComponent(azioneId)}`,
          { fatta },
          schemaVerbale,
        ),
      onSuccess: aggiorna,
    }),
  };
}
