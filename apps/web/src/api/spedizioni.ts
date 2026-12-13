/** F-205: clienti delle spedizioni e spedizioni dei lotti di produzione. */
import {
  schemaClienteSpedizioni,
  schemaElencoClientiSpedizioni,
  schemaElencoSpedizioni,
  schemaSpedizione,
  type DatiClienteSpedizioni,
  type DatiSpedizione,
  type ModificaClienteSpedizioni,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { BASE_API, api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiaveClienti = (tenantId: string) => ['t', tenantId, 'clienti-spedizioni'] as const;
const chiaveSpedizioni = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'spedizioni'] as const;
const base = (tenantId: string, sedeId: string) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/spedizioni`;

export interface FiltriElencoSpedizioni {
  cerca?: string | undefined;
  clienteId?: string | undefined;
  dal?: string | undefined;
  al?: string | undefined;
}

const parametri = (f: Record<string, string | boolean | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
};

export function queryClientiSpedizioni(
  tenantId: string,
  f: { cerca?: string | undefined; tutti?: boolean | undefined } = {},
) {
  return queryOptions({
    queryKey: [...chiaveClienti(tenantId), f] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/clienti-spedizioni${parametri({ cerca: f.cerca, tutti: f.tutti || undefined })}`,
        schemaElencoClientiSpedizioni,
        signal,
      ),
  });
}

export const urlCsvClientiSpedizioni = (tenantId: string) =>
  `${BASE_API}${t(tenantId)}/clienti-spedizioni.csv`;

export function useClientiSpedizioni(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaveClienti(tenantId) });
  return {
    crea: useMutation({
      mutationFn: (d: DatiClienteSpedizioni) =>
        api.post(`${t(tenantId)}/clienti-spedizioni`, d, schemaClienteSpedizioni),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: ModificaClienteSpedizioni & { id: string }) =>
        api.patch(
          `${t(tenantId)}/clienti-spedizioni/${encodeURIComponent(id)}`,
          d,
          schemaClienteSpedizioni,
        ),
      onSuccess: aggiorna,
    }),
  };
}

export function querySpedizioni(tenantId: string, sedeId: string, f: FiltriElencoSpedizioni = {}) {
  return queryOptions({
    queryKey: [...chiaveSpedizioni(tenantId, sedeId), f] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}${parametri({ ...f })}`, schemaElencoSpedizioni, signal),
  });
}

export const urlCsvSpedizioni = (
  tenantId: string,
  sedeId: string,
  f: FiltriElencoSpedizioni = {},
) => `${BASE_API}${base(tenantId, sedeId)}.csv${parametri({ ...f })}`;

export function useSpedizioni(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  // Anche i lotti di produzione (residuo) e i clienti (numero di spedizioni).
  const aggiorna = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chiaveSpedizioni(tenantId, sedeId) }),
      queryClient.invalidateQueries({
        queryKey: ['t', tenantId, 'sedi', sedeId, 'lotti-produzione'],
      }),
      queryClient.invalidateQueries({ queryKey: chiaveClienti(tenantId) }),
    ]);
  return {
    crea: useMutation({
      mutationFn: (d: DatiSpedizione) => api.post(base(tenantId, sedeId), d, schemaSpedizione),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base(tenantId, sedeId)}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
  };
}
