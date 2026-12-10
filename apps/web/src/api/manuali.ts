/** F-174: manuale HACCP della sede (documento dell'archivio collegato alla sede). */
import { schemaManualeCreato, schemaManualeSede, type NuovoManuale } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';
import { caricaFile } from './file.js';

const percorso = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/manuale-haccp`;

export function queryManuale(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'documenti', 'manuale', sedeId] as const,
    queryFn: ({ signal }) => api.get(percorso(tenantId, sedeId), schemaManualeSede, signal),
  });
}

/**
 * Crea il manuale della sede (se manca) e, con un file, ne salva una nuova versione; senza file
 * prepara solo il documento da compilare con un modello.
 */
export function useSalvaManuale(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      ...dati
    }: Omit<NuovoManuale, 'fileId'> & { file?: File | undefined }) => {
      const caricato = file
        ? await caricaFile(tenantId, file, { funzionalita: 'documenti', sedeId })
        : null;
      return api.post(
        percorso(tenantId, sedeId),
        { ...dati, ...(caricato ? { fileId: caricato.id } : {}) },
        schemaManualeCreato,
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'documenti'] }),
  });
}
