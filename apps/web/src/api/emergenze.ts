/** F-209: tipi di emergenza dell'azienda ed emergenze della sede. */
import {
  schemaDettaglioEmergenza,
  schemaElencoEmergenze,
  schemaElencoTipiEmergenza,
  schemaTipoEmergenza,
  type AttivazioneEmergenza,
  type ChiusuraEmergenza,
  type DatiTipoEmergenza,
  type NuovoEventoEmergenza,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const base = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/emergenze`;
const chiaveTipi = (tenantId: string) => ['t', tenantId, 'emergenze-tipi'] as const;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'emergenze'] as const;

export function queryTipiEmergenza(tenantId: string) {
  return queryOptions({
    queryKey: chiaveTipi(tenantId),
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/emergenze/tipi`, schemaElencoTipiEmergenza, signal),
  });
}

export function queryEmergenze(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaElencoEmergenze, signal),
  });
}

export function queryEmergenza(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`,
        schemaDettaglioEmergenza,
        signal,
      ),
  });
}

export function useTipiEmergenza(tenantId: string) {
  const qc = useQueryClient();
  const aggiorna = () => qc.invalidateQueries({ queryKey: chiaveTipi(tenantId) });
  return {
    crea: useMutation({
      mutationFn: (d: DatiTipoEmergenza) =>
        api.post(`${t(tenantId)}/emergenze/tipi`, d, schemaTipoEmergenza),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, d }: { id: string; d: DatiTipoEmergenza }) =>
        api.put(`${t(tenantId)}/emergenze/tipi/${encodeURIComponent(id)}`, d, schemaTipoEmergenza),
      onSuccess: aggiorna,
    }),
  };
}

export function useEmergenze(tenantId: string, sedeId: string) {
  const qc = useQueryClient();
  const aggiorna = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
      qc.invalidateQueries({ queryKey: ['t', tenantId, 'nc'] }),
    ]);
  const url = (id: string) => `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`;
  return {
    attiva: useMutation({
      mutationFn: (d: AttivazioneEmergenza) =>
        api.post(base(tenantId, sedeId), d, schemaDettaglioEmergenza),
      onSuccess: aggiorna,
    }),
    evento: useMutation({
      mutationFn: ({ id, d }: { id: string; d: NuovoEventoEmergenza }) =>
        api.post(`${url(id)}/eventi`, d, schemaDettaglioEmergenza),
      onSuccess: aggiorna,
    }),
    chiudi: useMutation({
      mutationFn: ({ id, d }: { id: string; d: ChiusuraEmergenza }) =>
        api.post(`${url(id)}/chiusura`, d, schemaDettaglioEmergenza),
      onSuccess: aggiorna,
    }),
  };
}
