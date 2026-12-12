/** Etichetta UE di prodotto (F-304, corsia B). */
import {
  schemaEtichettaExport,
  schemaTraduzioniProdotto,
  schemaEtichettaProdotto,
  schemaEtichettaPubblica,
  schemaLayoutEtichetta,
  type DatiEtichettaInput,
  type DatiLayoutEtichetta,
  type LinguaTraduzione,
  type MercatoExport,
  type SalvaTraduzioni,
  type StampaEtichetta,
} from '@haccp/shared';
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
// Sotto la chiave delle ricette: si aggiorna quando cambia una composizione.
const chiave = (tenantId: string, id: string) =>
  ['t', tenantId, 'ricette', 'etichetta', id] as const;

export function queryEtichetta(tenantId: string, id: string, stampa: StampaEtichetta) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(stampa))
    if (v !== null && v !== undefined) q.set(k, String(v));
  const s = q.toString();
  return queryOptions({
    queryKey: [...chiave(tenantId, id), s] as const,
    // Cambiando i parametri di stampa resta visibile l'anteprima precedente (il modulo non si smonta).
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta${s ? `?${s}` : ''}`,
        schemaEtichettaProdotto,
        signal,
      ),
  });
}

export function useSalvaEtichetta(tenantId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiEtichettaInput) =>
      api.put(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta`,
        d,
        schemaEtichettaProdotto,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, id) }),
  });
}

/** F-309: attiva (nuovo link) o disattiva la pagina pubblica del prodotto. */
export function usePaginaPubblica(tenantId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (attiva: boolean) =>
      api.post(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta/pubblica`,
        { attiva },
        schemaEtichettaProdotto,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId, id) }),
  });
}

/** Indirizzo del QR della pagina pubblica (SVG servito dall'api, con la sessione). */
export const urlQrPaginaPubblica = (tenantId: string, id: string, token: string) =>
  `/api/v1${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta/qr.svg?v=${token.slice(0, 8)}`;

/** F-309: pagina pubblica letta senza sessione. */
export function queryEtichettaPubblica(token: string) {
  return queryOptions({
    queryKey: ['etichetta-pubblica', token] as const,
    retry: false,
    queryFn: ({ signal }) =>
      api.get(`/e?t=${encodeURIComponent(token)}`, schemaEtichettaPubblica, signal),
  });
}

/** F-308: impaginazione delle etichette di prodotto dell'azienda. */
export function queryLayoutEtichetta(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'etichette', 'layout'] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/etichette/layout`, schemaLayoutEtichetta, signal),
  });
}

export function useSalvaLayoutEtichetta(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiLayoutEtichetta) =>
      api.put(`${t(tenantId)}/etichette/layout`, d, schemaLayoutEtichetta),
    onSuccess: (d) => {
      queryClient.setQueryData(queryLayoutEtichetta(tenantId).queryKey, d);
    },
  });
}

/** F-310: bozza di etichetta per l'esportazione, calcolata dall'api. */
export function queryEtichettaExport(tenantId: string, id: string, mercato: MercatoExport) {
  return queryOptions({
    queryKey: [...chiave(tenantId, id), 'export', mercato] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/etichetta-export?mercato=${mercato}`,
        schemaEtichettaExport,
        signal,
      ),
  });
}

/** F-311: traduzioni dei testi di etichetta del prodotto in una lingua. */
export function queryTraduzioni(tenantId: string, id: string, lingua: LinguaTraduzione) {
  return queryOptions({
    queryKey: [...chiave(tenantId, id), 'traduzioni', lingua] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/traduzioni?lingua=${lingua}`,
        schemaTraduzioniProdotto,
        signal,
      ),
  });
}

export function useSalvaTraduzioni(tenantId: string, id: string, lingua: LinguaTraduzione) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: SalvaTraduzioni) =>
      api.put(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/traduzioni?lingua=${lingua}`,
        d,
        schemaTraduzioniProdotto,
      ),
    onSuccess: async (d) => {
      queryClient.setQueryData(queryTraduzioni(tenantId, id, lingua).queryKey, d);
      // Anteprime in lingua dell'etichetta da ricalcolare.
      await queryClient.invalidateQueries({ queryKey: chiave(tenantId, id) });
    },
  });
}
