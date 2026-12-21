import { useQueryClient } from '@tanstack/react-query';
import { CODICI_ERRORE, conCodice } from '../api/errori.js';
import { chiaviQuery } from '../api/query.js';

/**
 * Dopo una conferma sbagliata (403 `CONFERMA_ERRATA`) si rilegge la sessione: alla quinta il
 * servizio la chiude, la lettura risponde 401 e si torna alla pagina di accesso.
 */
export function useDopoConfermaErrata() {
  const queryClient = useQueryClient();
  return (errore: unknown) => {
    if (conCodice(errore, CODICI_ERRORE.confermaErrata)) {
      void queryClient.invalidateQueries({ queryKey: chiaviQuery.sessione });
    }
  };
}
