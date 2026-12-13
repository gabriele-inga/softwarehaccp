/** F-228: riesame periodico del piano HACCP (scadenza, registro, conferma con la firma). */
import {
  schemaRegistroRiesame,
  schemaRiesame,
  type ConfigurazioneRiesame,
  type DatiRiesame,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t_ = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;

export function queryRiesame(tenantId: string, pianoId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'piani', pianoId, 'riesame'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t_(tenantId)}/piani/${encodeURIComponent(pianoId)}/riesame`,
        schemaRegistroRiesame,
        signal,
      ),
  });
}

/** Scritture del riesame: aggiornano registro, proposte, scadenze e cruscotto. */
export function useRiesame(tenantId: string, pianoId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  const piano = `${t_(tenantId)}/piani/${encodeURIComponent(pianoId)}`;
  return {
    configura: useMutation({
      mutationFn: (dati: ConfigurazioneRiesame) =>
        api.patch(
          `${piano}/riesame/configurazione`,
          dati,
          schemaRegistroRiesame.shape.configurazione,
        ),
      onSuccess: aggiorna,
    }),
    crea: useMutation({
      mutationFn: (dati: DatiRiesame) => api.post(`${piano}/riesami`, dati, schemaRiesame),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, dati }: { id: string; dati: DatiRiesame }) =>
        api.put(`${t_(tenantId)}/riesami/${encodeURIComponent(id)}`, dati, schemaRiesame),
      onSuccess: aggiorna,
    }),
    conferma: useMutation({
      mutationFn: ({ id, firmaId }: { id: string; firmaId: string }) =>
        api.post(
          `${t_(tenantId)}/riesami/${encodeURIComponent(id)}/conferma`,
          { firmaId },
          schemaRiesame,
        ),
      onSuccess: aggiorna,
    }),
  };
}
