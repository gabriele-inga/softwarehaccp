/** F-210: manuale di autocontrollo della sede (bozza, composizione e generazione del PDF). */
import {
  schemaManualeAutocontrollo,
  schemaManualeGenerato,
  type SalvaManualeAutocontrollo,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const percorso = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/manuale-autocontrollo`;

export function queryManualeAutocontrollo(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'documenti', 'manuale-autocontrollo', sedeId] as const,
    queryFn: ({ signal }) =>
      api.get(percorso(tenantId, sedeId), schemaManualeAutocontrollo, signal),
    // Mentre il PDF è in preparazione si aggiorna da solo.
    refetchInterval: (q) => {
      const stato = q.state.data?.ultimaGenerazione?.stato;
      return stato === 'in_coda' || stato === 'in_corso' ? 3000 : false;
    },
  });
}

/**
 * Anteprima HTML del manuale (stesso contenuto del PDF, testi salvati): sempre riletta, mai
 * conservata in cache (dati del momento).
 */
export function queryAnteprimaManuale(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'documenti', 'manuale-autocontrollo', sedeId, 'anteprima'] as const,
    queryFn: ({ signal }) => api.testo(`${percorso(tenantId, sedeId)}/anteprima`, signal),
    staleTime: 0,
    gcTime: 0,
  });
}

export function useManualeAutocontrollo(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  return {
    salva: useMutation({
      mutationFn: (dati: SalvaManualeAutocontrollo) =>
        api.put(percorso(tenantId, sedeId), dati, schemaManualeAutocontrollo),
      onSuccess: (m) => {
        queryClient.setQueryData(queryManualeAutocontrollo(tenantId, sedeId).queryKey, m);
      },
    }),
    genera: useMutation({
      mutationFn: () => api.post(`${percorso(tenantId, sedeId)}/genera`, {}, schemaManualeGenerato),
      onSuccess: aggiorna,
    }),
  };
}
