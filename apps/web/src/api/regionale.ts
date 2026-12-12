/** Profilo regionale (F-230, corsia B). */
import {
  schemaAdempimentoRegionale,
  schemaModificaProfiloRegionale,
  schemaProfiloRegionale,
  type CodiceRegione,
  type DatiAdempimentoRegionale,
  type ModificaAdempimentoRegionale,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;

export function queryProfiloRegionale(tenantId: string, tutti = false) {
  return queryOptions({
    queryKey: ['t', tenantId, 'profilo-regionale', { tutti }] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId)}/profilo-regionale${tutti ? '?tutti=true' : ''}`,
        schemaProfiloRegionale,
        signal,
      ),
  });
}

export function useRegionale(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () =>
    queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'profilo-regionale'] });
  return {
    impostaRegione: useMutation({
      mutationFn: (regione: CodiceRegione) =>
        api.put(`${base(tenantId)}/profilo-regionale`, { regione }, schemaModificaProfiloRegionale),
      onSuccess: aggiorna,
    }),
    crea: useMutation({
      mutationFn: (d: DatiAdempimentoRegionale) =>
        api.post(`${base(tenantId)}/adempimenti-regionali`, d, schemaAdempimentoRegionale),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: ModificaAdempimentoRegionale & { id: string }) =>
        api.patch(
          `${base(tenantId)}/adempimenti-regionali/${encodeURIComponent(id)}`,
          d,
          schemaAdempimentoRegionale,
        ),
      onSuccess: aggiorna,
    }),
  };
}
