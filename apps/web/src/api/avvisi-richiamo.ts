/** F-249: avviso al consumatore e avviso di revoca di un richiamo (F-244). */
import {
  schemaAvvisiRichiamo,
  schemaAvvisoRichiamo,
  type DatiAvvisoRichiamo,
  type TipoAvvisoRichiamo,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string, richiamoId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/richiami/${encodeURIComponent(richiamoId)}/avvisi`;
const chiave = (tenantId: string, sedeId: string, richiamoId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'richiami', richiamoId, 'avvisi'] as const;

export function queryAvvisiRichiamo(tenantId: string, sedeId: string, richiamoId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId, richiamoId),
    queryFn: ({ signal }) =>
      api.get(base(tenantId, sedeId, richiamoId), schemaAvvisiRichiamo, signal),
  });
}

export function useAvvisoRichiamo(
  tenantId: string,
  sedeId: string,
  richiamoId: string,
  tipo: TipoAvvisoRichiamo,
) {
  const qc = useQueryClient();
  const aggiorna = () => qc.invalidateQueries({ queryKey: chiave(tenantId, sedeId, richiamoId) });
  const percorso = `${base(tenantId, sedeId, richiamoId)}/${tipo}`;
  const salva = useMutation({
    mutationFn: (d: DatiAvvisoRichiamo) => api.put(percorso, d, schemaAvvisoRichiamo),
    onSuccess: aggiorna,
  });
  const stampa = useMutation({
    mutationFn: () => api.post(`${percorso}/stampa`, undefined, schemaAvvisoRichiamo),
    onSuccess: aggiorna,
  });
  return { salva, stampa };
}
