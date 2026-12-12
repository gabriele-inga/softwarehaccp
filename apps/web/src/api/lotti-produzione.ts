/** F-204: lotti di produzione e formato del codice lotto. */
import {
  schemaConfigCodiceLotto,
  schemaConfigCodiceLottoMateria,
  schemaElencoLottiProduzione,
  schemaFormatoCodiceLotto,
  schemaLottiUtilizzabili,
  schemaLottoProduzione,
  type DatiFormatoCodiceLotto,
  type DatiLottoProduzione,
  type StatoLottoProduzione,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { BASE_API, api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiaveConfig = (tenantId: string) => ['t', tenantId, 'codici-lotto'] as const;
const chiaveLotti = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'lotti-produzione'] as const;
const base = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/lotti-produzione`;

export function queryConfigCodiceLotto(tenantId: string) {
  return queryOptions({
    queryKey: chiaveConfig(tenantId),
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/codici-lotto`, schemaConfigCodiceLotto, signal),
  });
}

export function useConfigCodiceLotto(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaveConfig(tenantId) });
  return {
    formato: useMutation({
      mutationFn: (d: DatiFormatoCodiceLotto) =>
        api.put(`${t(tenantId)}/codici-lotto/formato`, d, schemaFormatoCodiceLotto),
      onSuccess: aggiorna,
    }),
    codiceProdotto: useMutation({
      mutationFn: ({ ricettaId, codice }: { ricettaId: string; codice: string | null }) =>
        api.put(`${t(tenantId)}/codici-lotto/prodotti/${encodeURIComponent(ricettaId)}`, {
          codice,
        }),
      onSuccess: aggiorna,
    }),
  };
}

/** F-240: formato del codice lotto interno dei lotti ricevuti e codici delle materie prime. */
const chiaveConfigMaterie = (tenantId: string) =>
  ['t', tenantId, 'codici-lotto', 'materie'] as const;

export function queryConfigCodiceLottoMaterie(tenantId: string) {
  return queryOptions({
    queryKey: chiaveConfigMaterie(tenantId),
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/codici-lotto/materie`, schemaConfigCodiceLottoMateria, signal),
  });
}

export function useConfigCodiceLottoMaterie(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaveConfigMaterie(tenantId) });
  return {
    formato: useMutation({
      mutationFn: (d: DatiFormatoCodiceLotto) =>
        api.put(`${t(tenantId)}/codici-lotto/materie/formato`, d, schemaFormatoCodiceLotto),
      onSuccess: aggiorna,
    }),
    codiceMateria: useMutation({
      mutationFn: ({ materiaPrimaId, codice }: { materiaPrimaId: string; codice: string | null }) =>
        api.put(`${t(tenantId)}/codici-lotto/materie/${encodeURIComponent(materiaPrimaId)}`, {
          codice,
        }),
      onSuccess: aggiorna,
    }),
  };
}

export function queryLottiProduzione(
  tenantId: string,
  sedeId: string,
  f: { stato?: StatoLottoProduzione | undefined; cerca?: string | undefined } = {},
) {
  const q = new URLSearchParams();
  if (f.stato) q.set('stato', f.stato);
  if (f.cerca) q.set('cerca', f.cerca);
  const s = q.toString();
  return queryOptions({
    queryKey: [...chiaveLotti(tenantId, sedeId), 'elenco', f] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}${s ? `?${s}` : ''}`, schemaElencoLottiProduzione, signal),
  });
}

export function queryLottoProduzione(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiaveLotti(tenantId, sedeId), 'dettaglio', id] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}/${encodeURIComponent(id)}`, schemaLottoProduzione, signal),
  });
}

export function queryLottiUtilizzabili(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: [...chiaveLotti(tenantId, sedeId), 'utilizzabili'] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}/utilizzabili`, schemaLottiUtilizzabili, signal),
  });
}

/** Indirizzo del CSV (link diretto con la sessione). */
export const urlCsvLottiProduzione = (tenantId: string, sedeId: string) =>
  `${BASE_API}${base(tenantId, sedeId)}.csv`;

export function useLottiProduzione(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  // Anche i lotti ricevuti: il residuo cambia con i consumi.
  const aggiorna = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chiaveLotti(tenantId, sedeId) }),
      queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi', sedeId, 'lotti'] }),
    ]);
  return {
    crea: useMutation({
      mutationFn: (d: DatiLottoProduzione) =>
        api.post(base(tenantId, sedeId), d, schemaLottoProduzione),
      onSuccess: aggiorna,
    }),
    stato: useMutation({
      mutationFn: ({ id, stato }: { id: string; stato: StatoLottoProduzione }) =>
        api.put(
          `${base(tenantId, sedeId)}/${encodeURIComponent(id)}/stato`,
          { stato },
          schemaLottoProduzione,
        ),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base(tenantId, sedeId)}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
  };
}
