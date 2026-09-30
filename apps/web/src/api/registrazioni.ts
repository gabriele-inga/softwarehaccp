/** F-032/F-033: schermata "Oggi" e invio delle registrazioni (aggiorna "Oggi" senza ricaricare). */
import {
  schemaCompilazione,
  schemaEsitoRegistrazione,
  schemaOggi,
  type NuovaRegistrazione,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;

export const chiaveOggi = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'oggi'] as const;

export function queryOggi(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaveOggi(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(`${base(tenantId, sedeId)}/oggi`, schemaOggi, signal),
    // Le finestre si aprono e si chiudono con il passare del tempo.
    refetchInterval: 60_000,
  });
}

export function useRegistra(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NuovaRegistrazione) =>
      api.post(`${base(tenantId, sedeId)}/registrazioni`, dati, schemaEsitoRegistrazione),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaveOggi(tenantId, sedeId) }),
  });
}

/** F-033: campi, limiti e azioni correttive di un punto da compilare. */
export function queryCompilazione(tenantId: string, sedeId: string, puntoId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'compilazione', puntoId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/punti-controllo/${encodeURIComponent(puntoId)}/compilazione`,
        schemaCompilazione,
        signal,
      ),
  });
}
