/** F-171: dati del titolare, sede legale, REA, PEC e visura dell'azienda; SCIA della sede. */
import {
  schemaDatiLegali,
  schemaSciaSede,
  type DatiLegali,
  type DatiModificaDatiLegali,
  type DatiModificaScia,
  type SciaSede,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';
import { caricaFile } from './file.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const percorsoAzienda = (tenantId: string) => `${t(tenantId)}/azienda/dati-legali`;
const percorsoScia = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/scia`;

const chiaveAzienda = (tenantId: string) => ['t', tenantId, 'dati-legali'] as const;
const chiaveScia = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'dati-legali', 'scia', sedeId] as const;

export function queryDatiLegali(tenantId: string) {
  return queryOptions({
    queryKey: chiaveAzienda(tenantId),
    queryFn: ({ signal }) => api.get(percorsoAzienda(tenantId), schemaDatiLegali, signal),
  });
}

export function queryScia(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaveScia(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(percorsoScia(tenantId, sedeId), schemaSciaSede, signal),
  });
}

/** Dopo un allegato si aggiornano anche l'archivio documenti e l'ispezione. */
function useAggiorna(tenantId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'documenti'] }),
      queryClient.invalidateQueries({
        queryKey: ['t', tenantId],
        predicate: (q) => q.queryKey.includes('ispezione'),
      }),
    ]);
}

export function useSalvaDatiLegali(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: DatiModificaDatiLegali) =>
      api.patch(percorsoAzienda(tenantId), dati, schemaDatiLegali),
    onSuccess: (d: DatiLegali) => {
      queryClient.setQueryData(chiaveAzienda(tenantId), d);
    },
  });
}

export function useCancellaTitolare(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(`${percorsoAzienda(tenantId)}/titolare`, schemaDatiLegali),
    onSuccess: (d: DatiLegali) => {
      queryClient.setQueryData(chiaveAzienda(tenantId), d);
    },
  });
}

/** Percorso dell'export JSON dei dati del titolare (scaricato dal browser con la sessione). */
export const urlExportTitolare = (tenantId: string) =>
  `/api/v1${percorsoAzienda(tenantId)}/titolare/export`;

export function useAllegaVisura(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: async ({ file, dataDocumento }: { file: File; dataDocumento: string | null }) => {
      const caricato = await caricaFile(tenantId, file, {
        funzionalita: 'documenti',
        sedeId: null,
      });
      return api.post(
        `${percorsoAzienda(tenantId)}/visura`,
        { fileId: caricato.id, dataDocumento },
        schemaDatiLegali,
      );
    },
    onSuccess: async (d: DatiLegali) => {
      queryClient.setQueryData(chiaveAzienda(tenantId), d);
      await aggiorna();
    },
  });
}

export function useSalvaScia(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: DatiModificaScia) =>
      api.patch(percorsoScia(tenantId, sedeId), dati, schemaSciaSede),
    onSuccess: (s: SciaSede) => {
      queryClient.setQueryData(chiaveScia(tenantId, sedeId), s);
    },
  });
}

export function useAllegaRicevuta(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: async ({ file, dataDocumento }: { file: File; dataDocumento: string | null }) => {
      const caricato = await caricaFile(tenantId, file, { funzionalita: 'documenti', sedeId });
      return api.post(
        `${percorsoScia(tenantId, sedeId)}/ricevuta`,
        { fileId: caricato.id, dataDocumento },
        schemaSciaSede,
      );
    },
    onSuccess: async (s: SciaSede) => {
      queryClient.setQueryData(chiaveScia(tenantId, sedeId), s);
      await aggiorna();
    },
  });
}
