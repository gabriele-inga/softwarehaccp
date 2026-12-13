/** F-330: schede dei prodotti finiti di una versione del piano HACCP. */
import { schemaProdottiVersionePiano } from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';

export function queryProdottiPiano(tenantId: string, versioneId: string) {
  return queryOptions({
    // Sotto la chiave dei piani: si aggiorna con le altre query del piano.
    queryKey: ['t', tenantId, 'piani', 'prodotti', versioneId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/versioni/${encodeURIComponent(versioneId)}/prodotti`,
        schemaProdottiVersionePiano,
        signal,
      ),
  });
}
