/** Allergeni delle ricette e matrice (F-303, corsia B). */
import { schemaAllergeniRicetta, schemaMatriceAllergeni, type TipoRicetta } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;

export function queryAllergeniRicetta(tenantId: string, id: string) {
  return queryOptions({
    // Sotto la chiave delle ricette: si aggiorna quando cambia una composizione.
    queryKey: ['t', tenantId, 'ricette', 'allergeni', id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/allergeni`,
        schemaAllergeniRicetta,
        signal,
      ),
  });
}

export function queryMatriceAllergeni(tenantId: string, tipo: TipoRicetta | null) {
  return queryOptions({
    queryKey: ['t', tenantId, 'ricette', 'matrice-allergeni', tipo] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/allergeni/matrice${tipo ? `?tipo=${tipo}` : ''}`,
        schemaMatriceAllergeni,
        signal,
      ),
  });
}
