/** F-098: audit interni con checklist. */
import {
  schemaChecklistVerifica,
  schemaElencoChecklistVerifica,
  schemaElencoVerificheInterne,
  schemaVerificaInterna,
  type CompilazioneVerifica,
  type DatiChecklistVerifica,
  type NuovaVerifica,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiaveChecklist = (tenantId: string) => ['t', tenantId, 'checklist-verifica'] as const;
const chiaveVerifiche = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'verifiche'] as const;
const baseVerifiche = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/verifiche`;

export function queryChecklistVerifica(tenantId: string, tutte = false) {
  return queryOptions({
    queryKey: [...chiaveChecklist(tenantId), tutte] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/checklist-verifica${tutte ? '?tutte=true' : ''}`,
        schemaElencoChecklistVerifica,
        signal,
      ),
  });
}

export function useChecklistVerifica(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaveChecklist(tenantId) });
  return {
    crea: useMutation({
      mutationFn: (d: DatiChecklistVerifica) =>
        api.post(`${t(tenantId)}/checklist-verifica`, d, schemaChecklistVerifica),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: { id: string; attiva: boolean }) =>
        api.patch(
          `${t(tenantId)}/checklist-verifica/${encodeURIComponent(id)}`,
          d,
          schemaChecklistVerifica,
        ),
      onSuccess: aggiorna,
    }),
  };
}

export function queryVerifiche(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaveVerifiche(tenantId, sedeId),
    queryFn: ({ signal }) =>
      api.get(baseVerifiche(tenantId, sedeId), schemaElencoVerificheInterne, signal),
  });
}

export function queryVerifica(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiaveVerifiche(tenantId, sedeId), id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${baseVerifiche(tenantId, sedeId)}/${encodeURIComponent(id)}`,
        schemaVerificaInterna,
        signal,
      ),
  });
}

export function useVerifiche(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () =>
    queryClient.invalidateQueries({ queryKey: chiaveVerifiche(tenantId, sedeId) });
  return {
    pianifica: useMutation({
      mutationFn: (d: NuovaVerifica) =>
        api.post(baseVerifiche(tenantId, sedeId), d, schemaVerificaInterna),
      onSuccess: aggiorna,
    }),
    compila: useMutation({
      mutationFn: ({ id, ...d }: CompilazioneVerifica & { id: string }) =>
        api.put(
          `${baseVerifiche(tenantId, sedeId)}/${encodeURIComponent(id)}`,
          d,
          schemaVerificaInterna,
        ),
      onSuccess: aggiorna,
    }),
    annulla: useMutation({
      mutationFn: (id: string) =>
        api.post(
          `${baseVerifiche(tenantId, sedeId)}/${encodeURIComponent(id)}/annulla`,
          undefined,
          schemaVerificaInterna,
        ),
      onSuccess: aggiorna,
    }),
  };
}
