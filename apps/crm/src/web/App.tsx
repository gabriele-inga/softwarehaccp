import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { vaiAllAccesso } from './accesso.js';
import { chiaviQuery, creaQueryClient } from './api/query.js';
import { creaRouter } from './router.js';

/**
 * Crea router e client delle query legati tra loro: a ogni 401 di una rotta protetta si torna
 * alla pagina di accesso e si svuota la memoria. Le prove passano una history in memoria.
 */
export function creaApp(history?: RouterHistory) {
  // Il client nasce prima del router ma lo usa solo più tardi, a una risposta 401.
  const legame: { router?: ReturnType<typeof creaRouter> } = {};
  const queryClient: QueryClient = creaQueryClient({
    suSessioneFinita: () => {
      // «Sessione scaduta» si dice solo a chi una sessione l'aveva: chi apre il CRM senza essere
      // entrato viene portato all'accesso dal router, senza frasi.
      const eraDentro = queryClient.getQueryData(chiaviQuery.sessione) !== undefined;
      if (eraDentro && legame.router) vaiAllAccesso(legame.router, queryClient, 'scaduta');
    },
  });
  const router = creaRouter(queryClient, history);
  legame.router = router;
  return { router, queryClient };
}

export function App({ router, queryClient }: ReturnType<typeof creaApp>) {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
