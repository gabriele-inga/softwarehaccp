/** F-206: albero di tracciabilità fino ai clienti, simulazione di richiamo e blocco dei lotti. */
import {
  schemaAlberoTracciabilita,
  schemaEsitoBloccoLotti,
  schemaRisultatoRicercaLotti,
  type BloccoLotti,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { BASE_API, api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;

export type OrigineAlbero = { lottoId: string } | { lottoProduzioneId: string };

const parametri = (o: OrigineAlbero, simulazione?: boolean) => {
  const q = new URLSearchParams(
    'lottoId' in o ? { lottoId: o.lottoId } : { lottoProduzioneId: o.lottoProduzioneId },
  );
  if (simulazione) q.set('simulazione', 'true');
  return q.toString();
};

export function queryCercaLottiTracciabili(tenantId: string, sedeId: string, q: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'tracciabilita', 'cerca', q] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/tracciabilita/cerca?q=${encodeURIComponent(q)}`,
        schemaRisultatoRicercaLotti,
        signal,
      ),
  });
}

export function queryAlberoTracciabilita(tenantId: string, sedeId: string, o: OrigineAlbero) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'tracciabilita', 'albero', o] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/tracciabilita?${parametri(o)}`,
        schemaAlberoTracciabilita,
        signal,
      ),
  });
}

export const urlCsvAlbero = (
  tenantId: string,
  sedeId: string,
  o: OrigineAlbero,
  simulazione: boolean,
) => `${BASE_API}${base(tenantId, sedeId)}/tracciabilita.csv?${parametri(o, simulazione)}`;

export function useBloccoLotti(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () =>
    Promise.all(
      ['tracciabilita', 'lotti', 'lotti-produzione'].map((k) =>
        queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi', sedeId, k] }),
      ),
    );
  return {
    bloccaTutti: useMutation({
      mutationFn: (d: BloccoLotti) =>
        api.post(`${base(tenantId, sedeId)}/tracciabilita/blocco`, d, schemaEsitoBloccoLotti),
      onSuccess: aggiorna,
    }),
    sbloccaLotto: useMutation({
      mutationFn: (lottoId: string) =>
        api.post(`${base(tenantId, sedeId)}/lotti/${encodeURIComponent(lottoId)}/blocco`, {
          bloccato: false,
        }),
      onSuccess: aggiorna,
    }),
  };
}
