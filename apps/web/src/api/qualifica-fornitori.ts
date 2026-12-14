/** F-232: qualifica fornitori (impostazioni, criteri, scheda, valutazioni). */
import {
  schemaCriterioQualifica,
  schemaEsitoEsempio,
  schemaFornitore,
  schemaImpostazioniQualifica,
  schemaSchedaQualifica,
  schemaValutazioneFornitore,
  type DatiConfigurazioneQualifica,
  type DatiCriterio,
  type DatiFornitore,
  type NuovaValutazione,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t_ = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;

export function queryImpostazioniQualifica(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'qualifica-fornitori'] as const,
    queryFn: ({ signal }) =>
      api.get(`${t_(tenantId)}/qualifica-fornitori`, schemaImpostazioniQualifica, signal),
  });
}

export function querySchedaQualifica(tenantId: string, fornitoreId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'fornitori', fornitoreId, 'qualifica'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t_(tenantId)}/fornitori/${encodeURIComponent(fornitoreId)}/qualifica`,
        schemaSchedaQualifica,
        signal,
      ),
  });
}

export function queryFornitore(tenantId: string, fornitoreId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'fornitori', fornitoreId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t_(tenantId)}/fornitori/${encodeURIComponent(fornitoreId)}`,
        schemaFornitore,
        signal,
      ),
  });
}

/** Scritture della qualifica: aggiornano impostazioni, fornitori, schede e compilazioni. */
export function useQualificaFornitori(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  const base = `${t_(tenantId)}/qualifica-fornitori`;
  return {
    configura: useMutation({
      mutationFn: (dati: DatiConfigurazioneQualifica) =>
        api.patch(base, dati, schemaImpostazioniQualifica),
      onSuccess: aggiorna,
    }),
    salvaCriterio: useMutation({
      mutationFn: ({ id, ...dati }: Partial<DatiCriterio> & { id?: string }) =>
        id
          ? api.patch(`${base}/criteri/${encodeURIComponent(id)}`, dati, schemaCriterioQualifica)
          : api.post(`${base}/criteri`, dati, schemaCriterioQualifica),
      onSuccess: aggiorna,
    }),
    esempio: useMutation({
      mutationFn: () => api.post(`${base}/criteri/esempio`, undefined, schemaEsitoEsempio),
      onSuccess: aggiorna,
    }),
  };
}

export function useSchedaFornitore(tenantId: string, fornitoreId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  const base = `${t_(tenantId)}/fornitori/${encodeURIComponent(fornitoreId)}`;
  return {
    valuta: useMutation({
      mutationFn: (dati: NuovaValutazione) =>
        api.post(`${base}/valutazioni`, dati, schemaValutazioneFornitore),
      onSuccess: aggiorna,
    }),
    anagrafica: useMutation({
      mutationFn: (dati: Partial<DatiFornitore>) => api.patch(base, dati, schemaFornitore),
      onSuccess: aggiorna,
    }),
  };
}
