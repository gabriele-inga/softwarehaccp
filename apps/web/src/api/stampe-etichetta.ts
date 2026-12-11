/** F-307 (corsia B): stampa delle etichette di prodotto su fogli e rotoli, con registro. */
import {
  schemaElencoStampeEtichette,
  schemaEsitoStampaEtichette,
  type RichiestaRistampaEtichette,
  type RichiestaStampaEtichette,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, ricettaId: string) =>
  `/t/${encodeURIComponent(tenantId)}/ricette/${encodeURIComponent(ricettaId)}/etichetta/stampe`;
const chiave = (tenantId: string, ricettaId: string) =>
  ['t', tenantId, 'ricette', ricettaId, 'etichetta', 'stampe'] as const;

export function queryStampeEtichette(tenantId: string, ricettaId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, ricettaId),
    queryFn: ({ signal }) =>
      api.get(base(tenantId, ricettaId), schemaElencoStampeEtichette, signal),
  });
}

function useAggiorna(tenantId: string, ricettaId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chiave(tenantId, ricettaId) }),
      queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'export'] }),
    ]);
}

export function useStampaEtichetteProdotto(tenantId: string, ricettaId: string) {
  const aggiorna = useAggiorna(tenantId, ricettaId);
  return useMutation({
    mutationFn: (d: RichiestaStampaEtichette) =>
      api.post(base(tenantId, ricettaId), d, schemaEsitoStampaEtichette),
    onSuccess: aggiorna,
  });
}

export function useRistampaEtichetteProdotto(tenantId: string, ricettaId: string) {
  const aggiorna = useAggiorna(tenantId, ricettaId);
  return useMutation({
    mutationFn: ({ stampaId, ...d }: RichiestaRistampaEtichette & { stampaId: string }) =>
      api.post(
        `${base(tenantId, ricettaId)}/${encodeURIComponent(stampaId)}/ristampa`,
        d,
        schemaEsitoStampaEtichette,
      ),
    onSuccess: aggiorna,
  });
}
