/** F-221: strumenti di misura della sede, tarature e verifiche. */
import {
  schemaElencoStrumenti,
  schemaSchedaStrumento,
  schemaStrumento,
  schemaVerificaStrumento,
  type DatiStrumento,
  type ModificaStrumento,
  type NuovaVerificaStrumento,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/strumenti`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'strumenti'] as const;

export function queryStrumenti(tenantId: string, sedeId: string, attrezzaturaId?: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), { attrezzatura: attrezzaturaId ?? null }] as const,
    queryFn: ({ signal }) =>
      api.get(
        attrezzaturaId
          ? `${base(tenantId, sedeId)}?attrezzatura=${encodeURIComponent(attrezzaturaId)}`
          : base(tenantId, sedeId),
        schemaElencoStrumenti,
        signal,
      ),
  });
}

export function querySchedaStrumento(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), id] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}/${encodeURIComponent(id)}`, schemaSchedaStrumento, signal),
  });
}

export function useNuovoStrumento(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: DatiStrumento) => api.post(base(tenantId, sedeId), dati, schemaStrumento),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

export function useModificaStrumento(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: ModificaStrumento) =>
      api.patch(`${base(tenantId, sedeId)}/${encodeURIComponent(id)}`, dati, schemaStrumento),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** Registra una taratura o verifica (aggiorna stato e prossima verifica dello strumento). */
export function useNuovaVerificaStrumento(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NuovaVerificaStrumento) =>
      api.post(
        `${base(tenantId, sedeId)}/${encodeURIComponent(id)}/verifiche`,
        dati,
        schemaVerificaStrumento,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** NC per uno strumento scaduto o fuori tolleranza. */
export function useNcStrumento(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post(
        `${base(tenantId, sedeId)}/${encodeURIComponent(id)}/nc`,
        {},
        z.object({ ncId: z.uuid() }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}
