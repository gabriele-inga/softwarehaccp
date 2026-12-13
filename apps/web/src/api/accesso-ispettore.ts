/**
 * F-172: link in sola lettura per l'organo di controllo. Lato azienda stato, generazione e
 * revoca; lato ispettore (senza account) vista e scaricamenti con il token nell'header.
 */
import {
  HEADER_TOKEN_ISPETTORE,
  schemaAccessoIspettoreCreato,
  schemaScaricamento,
  schemaStatoAccessoIspettore,
  schemaVistaIspettore,
  type NuovoAccessoIspettore,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, richiesta } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/accesso-ispettore`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'accesso-ispettore'] as const;

export function queryAccessoIspettore(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaStatoAccessoIspettore, signal),
  });
}

export function useGeneraAccessoIspettore(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (corpo: NuovoAccessoIspettore) =>
      api.post(base(tenantId, sedeId), corpo, schemaAccessoIspettoreCreato),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

export function useRevocaAccessoIspettore(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(base(tenantId, sedeId)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, sedeId) }),
  });
}

const conToken = (token: string) => ({ [HEADER_TOKEN_ISPETTORE]: token });

/**
 * Vista dell'ispettore. Ogni lettura è un'apertura registrata nell'audit: niente aggiornamenti
 * automatici né ritentativi (un link scaduto o revocato risponde 404).
 */
export function queryVistaIspettore(token: string) {
  return queryOptions({
    queryKey: ['ispettore', token] as const,
    queryFn: ({ signal }) =>
      richiesta('/ispettore', {
        schema: schemaVistaIspettore,
        segnale: signal,
        intestazioni: conToken(token),
      }),
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

/**
 * URL firmato di un file della vista o del pacchetto PDF (nell'audit come `scarica`, o come
 * `anteprima` quando lo chiede il visualizzatore, F-237).
 */
export function urlIspettore(
  token: string,
  cosa: { fileId: string } | 'pacchetto',
  scopo: 'anteprima' | 'scarica' = 'scarica',
) {
  const percorso =
    cosa === 'pacchetto'
      ? '/ispettore/pacchetto'
      : `/ispettore/file/${encodeURIComponent(cosa.fileId)}`;
  return richiesta(scopo === 'anteprima' ? `${percorso}?scopo=anteprima` : percorso, {
    schema: schemaScaricamento,
    intestazioni: conToken(token),
  });
}
