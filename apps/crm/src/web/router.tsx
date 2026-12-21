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
import { leggiRicerca } from './pagine/clienti/ricerca.js';
import { leggiParte, PARTE_REGISTRO, type ParteImpostazioni } from './pagine/impostazioni/parti.js';
import { leggiFiltriPromemoria } from './pagine/lavoro/filtri-promemoria.js';
import { leggiFiltri } from './pagine/registro/filtri-registro.js';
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

// ── Pagine pubbliche: accesso e attivazione ──
const accedi = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_ACCESSO,
  // Negli indirizzi solo un motivo, una pagina tra quelle fisse e i filtri dell'elenco: mai
  // email, nomi, codici o percorsi scritti per esteso.
  validateSearch: (ricerca: Record<string, unknown>): { motivo?: MotivoAccesso } & Ritorno => {
    const motivo = leggiMotivo(ricerca.motivo);
    return { ...(motivo ? { motivo } : {}), ...leggiRitorno(ricerca) };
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
        throw redirect({ to: PERCORSO_ACCESSO, search: ritornoDa(location) });
      }
      throw errore;
    }
  },
  component: lazyRouteComponent(() => import('./componenti/Guscio.js'), 'Guscio'),
});

const clienti = createRoute({
  getParentRoute: () => dentro,
  path: '/',
  validateSearch: leggiRicerca,
  component: lazyRouteComponent(() => import('./pagine/clienti/PaginaClienti.js'), 'PaginaClienti'),
});

// Nell'indirizzo solo l'identificativo, mai il nome dell'azienda.
const scheda = createRoute({
  getParentRoute: () => dentro,
  path: '/aziende/$id',
  component: lazyRouteComponent(() => import('./pagine/scheda/PaginaScheda.js'), 'PaginaScheda'),
});

const promemoria = createRoute({
  getParentRoute: () => dentro,
  path: '/promemoria',
  validateSearch: leggiFiltriPromemoria,
  component: lazyRouteComponent(
    () => import('./pagine/lavoro/PaginaPromemoria.js'),
    'PaginaPromemoria',
  ),
});

const registro = createRoute({
  getParentRoute: () => dentro,
  path: '/registro',
  validateSearch: leggiFiltri,
  component: lazyRouteComponent(
    () => import('./pagine/registro/PaginaRegistro.js'),
    'PaginaRegistro',
  ),
});

const impostazioni = createRoute({
  getParentRoute: () => dentro,
  path: '/impostazioni',
  validateSearch: (ricerca: Record<string, unknown>): { parte?: ParteImpostazioni } => {
    const parte = leggiParte(ricerca.parte);
    return parte ? { parte } : {};
  },
  beforeLoad: ({ location }) => {
    if ((location.search as Record<string, unknown>).parte === PARTE_REGISTRO) {
      throw redirect({ to: '/registro', search: {}, replace: true });
    }
  },
  component: lazyRouteComponent(
    () => import('./pagine/impostazioni/PaginaImpostazioni.js'),
    'PaginaImpostazioni',
  ),
});

const albero = radice.addChildren([
  accedi,
  attiva,
  dentro.addChildren([clienti, scheda, promemoria, registro, impostazioni]),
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
