/** Giacenze etichettate e anticipo degli avvisi (F-146, corsia B). */
import {
  schemaElencoGiacenze,
  schemaGiacenza,
  schemaImpostazioniGiacenze,
  type DatiEsitoGiacenza,
  type ImpostazioniGiacenze,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const sede = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
/** Chiave comune delle giacenze della sede (la stampa di un'etichetta interna la invalida). */
export const chiaveGiacenze = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'giacenze'] as const;

export function queryGiacenze(tenantId: string, sedeId: string, stato: 'aperte' | 'chiuse') {
  return queryOptions({
    queryKey: [...chiaveGiacenze(tenantId, sedeId), stato] as const,
    queryFn: ({ signal }) =>
      api.get(`${sede(tenantId, sedeId)}/giacenze?stato=${stato}`, schemaElencoGiacenze, signal),
    // Lo stato di scadenza cambia col giorno: si rilegge ogni minuto come «Oggi».
    refetchInterval: 60_000,
  });
}

export function useEsitoGiacenza(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ giacenzaId, ...d }: DatiEsitoGiacenza & { giacenzaId: string }) =>
      api.post(
        `${sede(tenantId, sedeId)}/giacenze/${encodeURIComponent(giacenzaId)}/esito`,
        d,
        schemaGiacenza,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaveGiacenze(tenantId, sedeId) }),
  });
}

export function queryImpostazioniGiacenze(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'giacenze', 'impostazioni'] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/giacenze/impostazioni`, schemaImpostazioniGiacenze, signal),
  });
}

export function useSalvaImpostazioniGiacenze(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: ImpostazioniGiacenze) =>
      api.put(`${t(tenantId)}/giacenze/impostazioni`, d, schemaImpostazioniGiacenze),
    onSuccess: (d) => {
      queryClient.setQueryData(queryImpostazioniGiacenze(tenantId).queryKey, d);
      // Lo stato «in scadenza» delle giacenze dipende dall'anticipo.
      void queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi'] });
    },
  });
}
