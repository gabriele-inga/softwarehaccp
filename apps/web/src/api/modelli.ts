/** F-027: modelli di registro (creazione e modifica dall'editor del consulente). */
import { schemaModello, type CampoModello, type TipoModello } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';
import { chiaviQuery } from './query.js';

export function useSalvaModello(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...dati
    }: {
      id?: string;
      nome: string;
      tipo: TipoModello;
      campi: CampoModello[];
    }) =>
      id
        ? api.patch(
            `/t/${encodeURIComponent(tenantId)}/modelli-registro/${encodeURIComponent(id)}`,
            { nome: dati.nome, campi: dati.campi },
            schemaModello,
          )
        : api.post(`/t/${encodeURIComponent(tenantId)}/modelli-registro`, dati, schemaModello),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaviQuery.modelli(tenantId) }),
  });
}
