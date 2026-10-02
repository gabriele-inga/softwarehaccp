/** F-047: attrezzature della sede. */
import {
  schemaAttrezzatura,
  schemaElencoAttrezzature,
  schemaPunto,
  schemaSchedaAttrezzatura,
  type DatiAttrezzatura,
  type ModificaAttrezzatura,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'attrezzature'] as const;

export const urlEtichettaAttrezzatura = (tenantId: string, sedeId: string, id: string) =>
  `${base(tenantId, sedeId)}/attrezzature/${encodeURIComponent(id)}/etichetta.pdf`;

export function queryAttrezzature(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}/attrezzature`, schemaElencoAttrezzature, signal),
  });
}

export function querySchedaAttrezzatura(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/attrezzature/${encodeURIComponent(id)}`,
        schemaSchedaAttrezzatura,
        signal,
      ),
  });
}

export function useNuovaAttrezzatura(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: DatiAttrezzatura) =>
      api.post(`${base(tenantId, sedeId)}/attrezzature`, dati, schemaAttrezzatura),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

export function useModificaAttrezzatura(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: ModificaAttrezzatura) =>
      api.patch(
        `${base(tenantId, sedeId)}/attrezzature/${encodeURIComponent(id)}`,
        dati,
        schemaAttrezzatura,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

/** Collega (o scollega, con `null`) un punto di controllo all'attrezzatura. */
export function useCollegaPunto(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ puntoId, attrezzaturaId }: { puntoId: string; attrezzaturaId: string | null }) =>
      api.patch(
        `${base(tenantId, sedeId)}/punti-controllo/${encodeURIComponent(puntoId)}`,
        { attrezzaturaId },
        schemaPunto,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi', sedeId] }),
  });
}
