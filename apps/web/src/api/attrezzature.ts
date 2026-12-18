/** F-047: attrezzature della sede. */
import {
  schemaAttrezzatura,
  schemaElencoAttrezzature,
  schemaPunto,
  schemaSchedaAttrezzatura,
  schemaIntervento,
  schemaPianoManutenzione,
  type DatiAttrezzatura,
  type ModificaAttrezzatura,
  type NuovoIntervento,
  type NuovoPianoManutenzione,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'attrezzature'] as const;

/** F-281: indirizzo del CSV delle attrezzature della sede (si apre nel visualizzatore). */
export const urlCsvAttrezzature = (tenantId: string, sedeId: string) =>
  `/api/v1${base(tenantId, sedeId)}/attrezzature.csv`;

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

/** F-048: nuovo piano di manutenzione, o modifica (es. disattivazione) di uno esistente. */
export function useSalvaPiano(tenantId: string, sedeId: string, attrezzaturaId: string) {
  const queryClient = useQueryClient();
  const percorso = `${base(tenantId, sedeId)}/attrezzature/${encodeURIComponent(attrezzaturaId)}/piani`;
  return useMutation({
    mutationFn: ({
      id,
      ...dati
    }: Partial<NuovoPianoManutenzione> & { id?: string; attivo?: boolean }) =>
      id
        ? api.patch(`${percorso}/${encodeURIComponent(id)}`, dati, schemaPianoManutenzione)
        : api.post(percorso, dati, schemaPianoManutenzione),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

/** F-048: registra un intervento (il programmato aggiorna la prossima data del piano). */
export function useNuovoIntervento(tenantId: string, sedeId: string, attrezzaturaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NuovoIntervento) =>
      api.post(
        `${base(tenantId, sedeId)}/attrezzature/${encodeURIComponent(attrezzaturaId)}/interventi`,
        dati,
        schemaIntervento,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}
