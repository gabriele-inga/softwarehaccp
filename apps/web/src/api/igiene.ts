/** Disponibilità alla manipolazione (F-220, corsia B). */
import {
  schemaDisponibilitaPersonale,
  schemaImpostazioniIgienePersonale,
  schemaMiaDisponibilita,
  schemaPeriodoNonDisponibilita,
  type NuovaNonDisponibilita,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/personale/disponibilita`;

export function queryDisponibilita(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'disponibilita'] as const,
    queryFn: ({ signal }) => api.get(base(tenantId), schemaDisponibilitaPersonale, signal),
  });
}

export function queryMiaDisponibilita(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'disponibilita', 'mia'] as const,
    queryFn: ({ signal }) => api.get(`${base(tenantId)}/mia`, schemaMiaDisponibilita, signal),
  });
}

export function useDisponibilita(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () =>
    queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'disponibilita'] });
  return {
    segna: useMutation({
      mutationFn: (d: NuovaNonDisponibilita) =>
        api.post(base(tenantId), d, schemaPeriodoNonDisponibilita),
      onSuccess: aggiorna,
    }),
    chiudi: useMutation({
      mutationFn: ({ id, al }: { id: string; al: string }) =>
        api.post(
          `${base(tenantId)}/${encodeURIComponent(id)}/chiudi`,
          { al },
          schemaPeriodoNonDisponibilita,
        ),
      onSuccess: aggiorna,
    }),
    cancella: useMutation({
      mutationFn: (id: string) => api.delete(`${base(tenantId)}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
    conservazione: useMutation({
      mutationFn: (conservazioneGiorni: number | null) =>
        api.put(
          `${base(tenantId)}/impostazioni`,
          { conservazioneGiorni },
          schemaImpostazioniIgienePersonale,
        ),
      onSuccess: aggiorna,
    }),
    segnala: useMutation({
      mutationFn: () => api.post(`${base(tenantId)}/segnalazione`, {}, schemaMiaDisponibilita),
      onSuccess: aggiorna,
    }),
  };
}
