import { RouterProvider } from '@tanstack/react-router';
import type { creaRouter } from './router.js';

/** Radice dell'app: il router (con la sua history) arriva da fuori, così i test usano la memoria. */
export function App({ router }: { router: ReturnType<typeof creaRouter> }) {
  return <RouterProvider router={router} />;
}
