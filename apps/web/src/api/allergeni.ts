/** Allergeni delle ricette e matrice (F-303, corsia B). */
import {
  schemaAllergeniRicetta,
  schemaElencoMenuAllergeni,
  schemaMatriceAllergeni,
  schemaMenuAllergeni,
  type ModificaMenuAllergeni,
  type TipoRicetta,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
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

/**
 * F-320: menu per cartello e scheda allergeni. Chiave sotto le esportazioni: la richiesta di un
 * PDF (che decide la versione) la aggiorna; `staleTime` nullo perché dipende anche dalle ricette.
 */
const chiaveMenu = (tenantId: string) => ['t', tenantId, 'export', 'menu-allergeni'] as const;

export function queryMenuAllergeni(tenantId: string) {
  return queryOptions({
    queryKey: chiaveMenu(tenantId),
    staleTime: 0,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/allergeni/menu`, schemaElencoMenuAllergeni, signal),
  });
}

export function useSalvaMenuAllergeni(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...d }: ModificaMenuAllergeni & { id: string | null }) =>
      id
        ? api.patch(
            `${t(tenantId)}/allergeni/menu/${encodeURIComponent(id)}`,
            d,
            schemaMenuAllergeni,
          )
        : api.post(
            `${t(tenantId)}/allergeni/menu`,
            { nome: d.nome ?? '', note: d.note ?? null, voci: d.voci ?? [] },
            schemaMenuAllergeni,
          ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaveMenu(tenantId) }),
  });
}
