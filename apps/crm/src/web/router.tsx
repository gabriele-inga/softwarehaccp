import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import {
  leggiMotivo,
  leggiRitorno,
  PERCORSO_ACCESSO,
  PERCORSO_ATTIVAZIONE,
  ritornoDa,
  type MotivoAccesso,
  type Ritorno,
} from './accesso.js';
import { eNonAutenticato } from './api/errori.js';
import { querySessione } from './api/query.js';
import { ErrorePagina } from './componenti/ErrorePagina.js';
import { PaginaAccedi } from './pagine/accesso/PaginaAccedi.js';
import { leggiParte, type ParteImpostazioni } from './pagine/impostazioni/parti.js';
import { PaginaNonTrovata } from './pagine/PaginaNonTrovata.js';

export interface ContestoRouter {
  queryClient: QueryClient;
}

const radice = createRootRouteWithContext<ContestoRouter>()({
  component: Outlet,
  notFoundComponent: PaginaNonTrovata,
  errorComponent: ErrorePagina,
});

/*
 * Il codice è diviso per pagina: chi apre l'accesso scarica solo l'accesso. L'attivazione, il
 * guscio e le pagine interne arrivano con `import()` quando servono (file della stessa origine,
 * come vuole la CSP).
 */
const paginaInArrivo = () => import('./pagine/PaginaInArrivo.js');

// ── Pagine pubbliche: accesso e attivazione ──
const accedi = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_ACCESSO,
  // Negli indirizzi solo un motivo e una pagina tra quelli fissi: mai email, nomi, codici o
  // percorsi scritti per esteso.
  validateSearch: (ricerca: Record<string, unknown>): { motivo?: MotivoAccesso; da?: Ritorno } => {
    const motivo = leggiMotivo(ricerca.motivo);
    const da = leggiRitorno(ricerca.da);
    return { ...(motivo ? { motivo } : {}), ...(da ? { da } : {}) };
  },
  component: PaginaAccedi,
});

const attiva = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_ATTIVAZIONE,
  component: lazyRouteComponent(
    () => import('./pagine/attivazione/PaginaAttiva.js'),
    'PaginaAttiva',
  ),
});

// ── Tutto il resto vuole la sessione: chi non l'ha finisce all'accesso ──
const dentro = createRoute({
  getParentRoute: () => radice,
  id: 'dentro',
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData(querySessione);
    } catch (errore) {
      // `redirect` è il modo del router per cambiare pagina da `beforeLoad`.
      if (eNonAutenticato(errore)) {
        const da = ritornoDa(location);
        throw redirect({ to: PERCORSO_ACCESSO, search: da ? { da } : {} });
      }
      throw errore;
    }
  },
  component: lazyRouteComponent(() => import('./componenti/Guscio.js'), 'Guscio'),
});

const clienti = createRoute({
  getParentRoute: () => dentro,
  path: '/',
  component: lazyRouteComponent(paginaInArrivo, 'PaginaClientiInArrivo'),
});

const promemoria = createRoute({
  getParentRoute: () => dentro,
  path: '/promemoria',
  component: lazyRouteComponent(paginaInArrivo, 'PaginaPromemoriaInArrivo'),
});

const impostazioni = createRoute({
  getParentRoute: () => dentro,
  path: '/impostazioni',
  validateSearch: (ricerca: Record<string, unknown>): { parte?: ParteImpostazioni } => {
    const parte = leggiParte(ricerca.parte);
    return parte ? { parte } : {};
  },
  component: lazyRouteComponent(
    () => import('./pagine/impostazioni/PaginaImpostazioni.js'),
    'PaginaImpostazioni',
  ),
});

const albero = radice.addChildren([
  accedi,
  attiva,
  dentro.addChildren([clienti, promemoria, impostazioni]),
]);

export function creaRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree: albero,
    context: { queryClient },
    defaultPreload: false,
    ...(history ? { history } : {}),
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof creaRouter>;
  }
}
