/** F-238: testo scritto nel software di un documento (bozza e contenuto della versione). */
import { schemaTestoDocumento, type ContenutoTesto } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';
import { ErroreApi } from './errori.js';

const base = (tenantId: string, documentoId: string) =>
  `/t/${encodeURIComponent(tenantId)}/documenti/${encodeURIComponent(documentoId)}/testo`;

/** Testo del documento; `null` se il documento non è (ancora) stato scritto nel software. */
export function queryTestoDocumento(tenantId: string, documentoId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'documenti', documentoId, 'testo'] as const,
    queryFn: async ({ signal }) => {
      try {
        return await api.get(base(tenantId, documentoId), schemaTestoDocumento, signal);
      } catch (e) {
        if (e instanceof ErroreApi && e.stato === 404) return null;
        throw e;
      }
    },
  });
}

export const salvaBozzaTesto = (tenantId: string, documentoId: string, contenuto: ContenutoTesto) =>
  api.put(`${base(tenantId, documentoId)}/bozza`, { contenuto }, schemaTestoDocumento);

export const salvaTestoVersione = (
  tenantId: string,
  documentoId: string,
  contenuto: ContenutoTesto,
  versioneId: string,
) => api.put(base(tenantId, documentoId), { contenuto, versioneId }, schemaTestoDocumento);
