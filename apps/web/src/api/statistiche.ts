/** F-208: statistiche della sede su un periodo (JSON e indirizzo del CSV). */
import { schemaStatistica, type FiltriStatistiche } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { BASE_API, api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/statistiche`;
const parametri = (f: FiltriStatistiche) =>
  new URLSearchParams({ tipo: f.tipo, dal: f.dal, al: f.al }).toString();

export function queryStatistica(tenantId: string, sedeId: string, f: FiltriStatistiche) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'statistiche', f.tipo, f.dal, f.al] as const,
    queryFn: ({ signal }) =>
      api.get(`${base(tenantId, sedeId)}?${parametri(f)}`, schemaStatistica, signal),
  });
}

/** Indirizzo del CSV (link diretto con la sessione). */
export const urlCsvStatistica = (tenantId: string, sedeId: string, f: FiltriStatistiche) =>
  `${BASE_API}${base(tenantId, sedeId)}.csv?${parametri(f)}`;
