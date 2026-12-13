/** F-222: piano di campionamento della sede ed esiti di laboratorio. */
import {
  schemaElencoPericoliCollegabili,
  schemaElencoVociAnalisi,
  schemaEsitoAnalisi,
  schemaSchedaVoceAnalisi,
  schemaVoceAnalisi,
  type DatiVoceAnalisi,
  type ModificaVoceAnalisi,
  type NuovoEsitoAnalisi,
  type ValutazioneEsitoAnalisi,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/analisi`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'analisi'] as const;
const voce = (tenantId: string, sedeId: string, id: string) =>
  `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`;

export function queryVociAnalisi(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaElencoVociAnalisi, signal),
  });
}

export function queryPericoliAnalisi(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), 'pericoli'] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}/pericoli`, schemaElencoPericoliCollegabili, signal),
  });
}

export function querySchedaVoceAnalisi(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), 'voce', id] as const,
    queryFn: ({ signal }) => api.get(voce(tenantId, sedeId, id), schemaSchedaVoceAnalisi, signal),
  });
}

export function useNuovaVoceAnalisi(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: DatiVoceAnalisi) =>
      api.post(base(tenantId, sedeId), dati, schemaVoceAnalisi),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

export function useModificaVoceAnalisi(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: ModificaVoceAnalisi) =>
      api.patch(voce(tenantId, sedeId, id), dati, schemaVoceAnalisi),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** Registra l'esito di un campionamento (aggiorna stato e prossimo campionamento). */
export function useNuovoEsitoAnalisi(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NuovoEsitoAnalisi) =>
      api.post(`${voce(tenantId, sedeId, id)}/esiti`, dati, schemaEsitoAnalisi),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** Completa la valutazione dei parametri "da valutare" di un esito. */
export function useValutazioneEsitoAnalisi(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ esitoId, ...dati }: ValutazioneEsitoAnalisi & { esitoId: string }) =>
      api.post(
        `${voce(tenantId, sedeId, id)}/esiti/${encodeURIComponent(esitoId)}/valutazione`,
        dati,
        schemaEsitoAnalisi,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** NC per un esito non soddisfacente registrato senza. */
export function useNcEsitoAnalisi(tenantId: string, sedeId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (esitoId: string) =>
      api.post(
        `${voce(tenantId, sedeId, id)}/esiti/${encodeURIComponent(esitoId)}/nc`,
        {},
        z.object({ ncId: z.uuid() }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}
