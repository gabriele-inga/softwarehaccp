/** F-050…F-052: non conformità e gravità. */
import {
  schemaDettaglioNc,
  schemaElencoGravita,
  schemaElencoNc,
  schemaNc,
  type ModificaGravita,
  type ModificaNc,
  type NuovaNc,
  type TransizioneNc,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
export const chiaviNc = {
  gravita: (tenantId: string) => ['t', tenantId, 'gravita-nc'] as const,
  tutte: (tenantId: string) => ['t', tenantId, 'nc'] as const,
};

export function queryGravita(tenantId: string) {
  return queryOptions({
    queryKey: chiaviNc.gravita(tenantId),
    queryFn: ({ signal }) => api.get(`${t(tenantId)}/gravita-nc`, schemaElencoGravita, signal),
  });
}

export function useSalvaGravita(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: ModificaGravita) =>
      api.put(`${t(tenantId)}/gravita-nc`, dati, schemaElencoGravita),
    onSuccess: (dati) => {
      queryClient.setQueryData(chiaviNc.gravita(tenantId), dati);
    },
  });
}

export function queryElencoNc(tenantId: string, sedeId: string, stato: string) {
  return queryOptions({
    queryKey: [...chiaviNc.tutte(tenantId), 'sede', sedeId, stato] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/nc${stato ? `?stato=${stato}` : ''}`,
        schemaElencoNc,
        signal,
      ),
  });
}

export function queryNc(tenantId: string, ncId: string) {
  return queryOptions({
    queryKey: [...chiaviNc.tutte(tenantId), ncId] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}`, schemaDettaglioNc, signal),
  });
}

function useAggiornaNc(tenantId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: chiaviNc.tutte(tenantId) });
}

export function useApriNc(tenantId: string, sedeId: string) {
  const aggiorna = useAggiornaNc(tenantId);
  return useMutation({
    mutationFn: (dati: NuovaNc) =>
      api.post(`${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/nc`, dati, schemaNc),
    onSuccess: aggiorna,
  });
}

export function useModificaNc(tenantId: string, ncId: string) {
  const aggiorna = useAggiornaNc(tenantId);
  return useMutation({
    mutationFn: (dati: ModificaNc) =>
      api.patch(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}`, dati, schemaNc),
    onSuccess: aggiorna,
  });
}

export function useTransizioneNc(tenantId: string, ncId: string) {
  const aggiorna = useAggiornaNc(tenantId);
  return useMutation({
    mutationFn: (dati: TransizioneNc) =>
      api.post(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}/transizioni`, dati, schemaNc),
    onSuccess: aggiorna,
  });
}
