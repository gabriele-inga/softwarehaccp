/** Iscrizione di questo browser alle notifiche Web Push (F-094, corsia B). */
import { schemaStatoPush, type IscrizionePush, type StatoPush } from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const chiave = ['me', 'push'] as const;

export const queryPush = queryOptions({
  queryKey: chiave,
  queryFn: ({ signal }) => api.get('/me/push', schemaStatoPush, signal),
});

export function useIscrizionePush() {
  const queryClient = useQueryClient();
  const aggiorna = (dati: StatoPush) => {
    queryClient.setQueryData(chiave, dati);
  };
  return {
    iscrivi: useMutation({
      mutationFn: (d: IscrizionePush) => api.post('/me/push/iscrizioni', d, schemaStatoPush),
      onSuccess: aggiorna,
    }),
    disiscrivi: useMutation({
      mutationFn: (endpoint: string) =>
        api.post('/me/push/disiscrizione', { endpoint }, schemaStatoPush),
      onSuccess: aggiorna,
    }),
  };
}
