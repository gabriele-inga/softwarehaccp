/** F-229: preparazione al controllo della sede (autovalutazione dai dati). */
import { schemaPreparazioneControllo } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryPreparazioneControllo(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'preparazione-controllo'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/preparazione-controllo`,
        schemaPreparazioneControllo,
        signal,
      ),
  });
}
