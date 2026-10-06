/** F-164: modelli di documento (piattaforma ed azienda). */
import {
  schemaCompilazioneDocumento,
  schemaElencoModelliDocumento,
  schemaModelloDocumento,
  type DatiModelloDocumento,
  type ModificaModelloDocumento,
  type NuovaCompilazione,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}/modelli-documento`;
const chiave = (tenantId: string) => ['t', tenantId, 'modelli-documento'] as const;

export function queryModelliDocumento(tenantId: string, tutti = false) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'elenco', tutti] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId)}${tutti ? '?tutti=true' : ''}`,
        schemaElencoModelliDocumento,
        signal,
      ),
  });
}

export function queryModelloDocumento(tenantId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), id] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId)}/${encodeURIComponent(id)}`, schemaModelloDocumento, signal),
  });
}

export function useModelliDocumento(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    crea: useMutation({
      mutationFn: (d: DatiModelloDocumento) => api.post(base(tenantId), d, schemaModelloDocumento),
      onSuccess: aggiorna,
    }),
    copia: useMutation({
      mutationFn: (id: string) =>
        api.post(
          `${base(tenantId)}/${encodeURIComponent(id)}/copia`,
          undefined,
          schemaModelloDocumento,
        ),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: ModificaModelloDocumento & { id: string }) =>
        api.patch(`${base(tenantId)}/${encodeURIComponent(id)}`, d, schemaModelloDocumento),
      onSuccess: aggiorna,
    }),
  };
}

/** F-166: compila un modello; il PDF si prepara come esportazione. */
export function useCompila(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: NuovaCompilazione) =>
      api.post(`/t/${encodeURIComponent(tenantId)}/compilazioni`, d, schemaCompilazioneDocumento),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'export'] }),
  });
}

/** F-167: ultima compilazione archiviata in un documento (per ricompilarlo). */
export function queryUltimaCompilazione(tenantId: string, documentoId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'compilazioni', 'documento', documentoId] as const,
    queryFn: async ({ signal }) =>
      (
        await api.get(
          `/t/${encodeURIComponent(tenantId)}/compilazioni?documentoId=${encodeURIComponent(documentoId)}`,
          z.object({ compilazioni: z.array(schemaCompilazioneDocumento) }),
          signal,
        )
      ).compilazioni[0] ?? null,
  });
}
