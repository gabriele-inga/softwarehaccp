/** Etichette interne delle preparazioni (F-103, corsia B). */
import {
  schemaDurataInterna,
  schemaEtichettaInterna,
  schemaImpostazioniEtichettaInterna,
  schemaPropostaEtichettaInterna,
  schemaRegistroEtichetteInterne,
  type DatiDurataInterna,
  type ImpostazioniEtichettaInterna,
  type RichiestaEtichettaInterna,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const sede = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
const chiaveSede = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'etichette-interne'] as const;

export function queryDurataInterna(tenantId: string, ricettaId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'ricette', 'durata-interna', ricettaId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(ricettaId)}/durata-interna`,
        schemaDurataInterna,
        signal,
      ),
  });
}

export function useSalvaDurataInterna(tenantId: string, ricettaId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiDurataInterna) =>
      api.put(
        `${t(tenantId)}/ricette/${encodeURIComponent(ricettaId)}/durata-interna`,
        d,
        schemaDurataInterna,
      ),
    onSuccess: (d) => {
      queryClient.setQueryData(queryDurataInterna(tenantId, ricettaId).queryKey, d);
      // Le proposte di stampa delle preparazioni dipendono dalla durata.
      void queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi'] });
    },
  });
}

export function queryPropostaEtichetta(tenantId: string, sedeId: string, preparazioneId: string) {
  return queryOptions({
    queryKey: [...chiaveSede(tenantId, sedeId), 'proposta', preparazioneId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${sede(tenantId, sedeId)}/preparazioni/${encodeURIComponent(preparazioneId)}/etichetta-interna`,
        schemaPropostaEtichettaInterna,
        signal,
      ),
    staleTime: 0,
  });
}

export function queryRegistroEtichette(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: [...chiaveSede(tenantId, sedeId), 'registro'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${sede(tenantId, sedeId)}/etichette-interne`,
        schemaRegistroEtichetteInterne,
        signal,
      ),
  });
}

export function useStampaEtichette(tenantId: string, sedeId: string, preparazioneId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: RichiestaEtichettaInterna) =>
      api.post(
        `${sede(tenantId, sedeId)}/preparazioni/${encodeURIComponent(preparazioneId)}/etichette-interne`,
        d,
        schemaEtichettaInterna,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [...chiaveSede(tenantId, sedeId), 'registro'] }),
  });
}

/** F-144: campi facoltativi delle etichette interne dell'azienda. */
export function queryImpostazioniEtichette(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'etichette-interne', 'impostazioni'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/etichette-interne/impostazioni`,
        schemaImpostazioniEtichettaInterna,
        signal,
      ),
  });
}

export function useSalvaImpostazioniEtichette(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: ImpostazioniEtichettaInterna) =>
      api.put(
        `${t(tenantId)}/etichette-interne/impostazioni`,
        d,
        schemaImpostazioniEtichettaInterna,
      ),
    onSuccess: (d) => {
      queryClient.setQueryData(queryImpostazioniEtichette(tenantId).queryKey, d);
      // Le proposte di stampa riportano i campi scelti.
      void queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi'] });
    },
  });
}
