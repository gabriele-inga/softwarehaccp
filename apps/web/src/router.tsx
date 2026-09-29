import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router';
import { Shell } from './componenti/Shell.js';
import { PaginaDemo } from './pagine/PaginaDemo.js';
import { PaginaInPreparazione } from './pagine/PaginaInPreparazione.js';
import { PaginaNonTrovata } from './pagine/PaginaNonTrovata.js';

const radice = createRootRoute({
  component: Shell,
  notFoundComponent: PaginaNonTrovata,
});

const inizio = createRoute({ getParentRoute: () => radice, path: '/', component: PaginaDemo });

// Sezioni segnaposto: verranno sostituite dai moduli (e spostate sotto /t/:t/).
const registri = createRoute({
  getParentRoute: () => radice,
  path: '/registri',
  component: () => <PaginaInPreparazione sezione="registri" />,
});
const nonConformita = createRoute({
  getParentRoute: () => radice,
  path: '/non-conformita',
  component: () => <PaginaInPreparazione sezione="nonConformita" />,
});
const documenti = createRoute({
  getParentRoute: () => radice,
  path: '/documenti',
  component: () => <PaginaInPreparazione sezione="documenti" />,
});
const altro = createRoute({
  getParentRoute: () => radice,
  path: '/altro',
  component: () => <PaginaInPreparazione sezione="altro" />,
});

const alberoRotte = radice.addChildren([inizio, registri, nonConformita, documenti, altro]);

/** Crea il router; nei test si passa una memory history. */
export function creaRouter(history?: RouterHistory) {
  return createRouter({ routeTree: alberoRotte, history, defaultPreload: 'intent' });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof creaRouter>;
  }
}
