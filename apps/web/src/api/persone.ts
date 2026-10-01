/** F-020: persone dell'azienda e inviti. */
import {
  schemaPermessiMembro,
  type VoceOverrideApi,
  schemaInvitoAccettato,
  schemaInvitoInAttesa,
  schemaInvitoRicevuto,
  schemaMembro,
  schemaPersone,
  type ModificaMembro,
  type NuovoInvito,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'persone'] as const;

export function queryPersone(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(`${t(tenantId)}/persone`, schemaPersone, signal),
  });
}

function useAggiorna(tenantId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
}

export function useInvita(tenantId: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: (dati: NuovoInvito) =>
      api.post(`${t(tenantId)}/inviti`, dati, schemaInvitoInAttesa),
    onSuccess: aggiorna,
  });
}

export function useRevocaInvito(tenantId: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: (id: string) => api.post(`${t(tenantId)}/inviti/${encodeURIComponent(id)}/revoca`),
    onSuccess: aggiorna,
  });
}

export function useModificaMembro(tenantId: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: ({ id, ...dati }: ModificaMembro & { id: string }) =>
      api.patch(`${t(tenantId)}/membri/${encodeURIComponent(id)}`, dati, schemaMembro),
    onSuccess: aggiorna,
  });
}

export function useRevocaMembro(tenantId: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: (id: string) => api.post(`${t(tenantId)}/membri/${encodeURIComponent(id)}/revoca`),
    onSuccess: aggiorna,
  });
}

export function queryInvitoRicevuto(token: string) {
  return queryOptions({
    queryKey: ['invito', token] as const,
    queryFn: ({ signal }) =>
      api.get(`/inviti/${encodeURIComponent(token)}`, schemaInvitoRicevuto, signal),
    retry: false,
  });
}

export function useAccettaInvito(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post(`/inviti/${encodeURIComponent(token)}/accetta`, undefined, schemaInvitoAccettato),
    // Nuova azienda in `/me`: si ricarica la sessione.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  });
}

/** F-021: default, tetti e override dei permessi di un membro. */
export function queryPermessi(tenantId: string, membroId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'persone', 'permessi', membroId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/membri/${encodeURIComponent(membroId)}/permessi`,
        schemaPermessiMembro,
        signal,
      ),
  });
}

export function useSalvaPermessi(tenantId: string, membroId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (override: VoceOverrideApi[]) =>
      api.put(
        `${t(tenantId)}/membri/${encodeURIComponent(membroId)}/permessi`,
        { override },
        schemaPermessiMembro,
      ),
    onSuccess: (dati) => {
      queryClient.setQueryData(['t', tenantId, 'persone', 'permessi', membroId], dati);
    },
  });
}
