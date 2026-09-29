import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import type { creaRouter } from './router.js';

/**
 * Radice dell'app: router (con la sua history) e client delle query arrivano da fuori, così i
 * test usano la memoria e un client isolato.
 */
export function App({
  router,
  queryClient,
}: {
  router: ReturnType<typeof creaRouter>;
  queryClient: QueryClient;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
