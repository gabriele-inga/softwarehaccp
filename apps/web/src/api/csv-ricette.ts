/** Import/export CSV di schede delle materie prime e ricette (F-312, corsia B). */
import { schemaEsitoImportCsv, type RichiestaImportCsv } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export type OggettoCsv = 'materie' | 'ricette';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const PERCORSI = {
  materie: { importa: '/materie-prime/importa', esporta: '/materie-prime/schede.csv' },
  ricette: { importa: '/ricette/importa', esporta: '/ricette/esporta.csv' },
} as const;

/** Indirizzo del CSV da scaricare (link diretto, con la sessione). */
export const urlEsportaCsv = (tenantId: string, oggetto: OggettoCsv) =>
  `/api/v1${t(tenantId)}${PERCORSI[oggetto].esporta}`;

/** Anteprima (senza `conferma`) o applicazione dell'import. */
export function useImportaCsv(tenantId: string, oggetto: OggettoCsv) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (r: RichiestaImportCsv) =>
      api.post(`${t(tenantId)}${PERCORSI[oggetto].importa}`, r, schemaEsitoImportCsv),
    onSuccess: (esito) => {
      if (esito.applicato) void queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
    },
  });
}
