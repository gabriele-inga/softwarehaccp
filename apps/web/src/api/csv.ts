/** Import CSV delle anagrafiche (F-279): anteprima (senza `conferma`) o applicazione. */
import { schemaEsitoImportCsv, type RichiestaImportCsv } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

/** `percorso` è la rotta dell'import dentro l'azienda, es. `/clienti-spedizioni/importa`. */
export function useImportaCsvTabella(tenantId: string, percorso: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (r: RichiestaImportCsv) =>
      api.post(`/t/${encodeURIComponent(tenantId)}${percorso}`, r, schemaEsitoImportCsv),
    onSuccess: (esito) => {
      if (esito.applicato) void queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
    },
  });
}
export type EsitoImportaCsv = NonNullable<ReturnType<typeof useImportaCsvTabella>['data']>;
