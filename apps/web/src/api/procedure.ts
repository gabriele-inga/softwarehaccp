/** F-231: procedure operative dell'azienda (catalogo in `@haccp/shared`). */
import {
  schemaElencoProcedure,
  schemaProcedura,
  type DatiProcedura,
  type NuovaProcedura,
  type TipologiaAttivita,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t_ = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;

export interface FiltroProcedure {
  sede?: string | undefined;
  tipologia?: TipologiaAttivita | undefined;
  inVigore?: boolean;
  archiviate?: boolean;
}

export function queryProcedure(tenantId: string, filtro: FiltroProcedure = {}) {
  const q = new URLSearchParams();
  if (filtro.sede) q.set('sede', filtro.sede);
  if (filtro.tipologia) q.set('tipologia', filtro.tipologia);
  if (filtro.inVigore) q.set('inVigore', 'true');
  if (filtro.archiviate) q.set('archiviate', 'true');
  const query = q.toString();
  return queryOptions({
    queryKey: ['t', tenantId, 'procedure', 'elenco', query] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t_(tenantId)}/procedure${query ? `?${query}` : ''}`,
        schemaElencoProcedure,
        signal,
      ),
  });
}

export function queryProcedura(tenantId: string, proceduraId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'procedure', proceduraId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t_(tenantId)}/procedure/${encodeURIComponent(proceduraId)}`,
        schemaProcedura,
        signal,
      ),
  });
}

/** Scritture: aggiornano elenco, dettaglio, manuale e ispezione. */
export function useProcedure(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  const url = (id: string) => `${t_(tenantId)}/procedure/${encodeURIComponent(id)}`;
  return {
    adotta: useMutation({
      mutationFn: (dati: NuovaProcedura) =>
        api.post(`${t_(tenantId)}/procedure`, dati, schemaProcedura),
      onSuccess: aggiorna,
    }),
    salva: useMutation({
      mutationFn: ({ id, dati }: { id: string; dati: DatiProcedura }) =>
        api.put(url(id), dati, schemaProcedura),
      onSuccess: aggiorna,
    }),
    approva: useMutation({
      mutationFn: ({ id, firmaId }: { id: string; firmaId: string }) =>
        api.post(`${url(id)}/approva`, { firmaId }, schemaProcedura),
      onSuccess: aggiorna,
    }),
    archivia: useMutation({
      mutationFn: ({ id, archiviata }: { id: string; archiviata: boolean }) =>
        api.post(`${url(id)}/archiviazione`, { archiviata }, schemaProcedura),
      onSuccess: aggiorna,
    }),
  };
}
