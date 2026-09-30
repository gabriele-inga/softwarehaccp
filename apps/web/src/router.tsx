import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router';
import {
  PERCORSO_ACCESSO,
  PERCORSO_CREA_AZIENDA,
  PERCORSO_DUE_FATTORI,
  percorsoSicuro,
} from './accesso.js';
import { Shell } from './componenti/Shell.js';
import { PaginaAccedi } from './pagine/accesso/PaginaAccedi.js';
import { PaginaNuovaPassword } from './pagine/accesso/PaginaNuovaPassword.js';
import { PaginaRecuperoPassword } from './pagine/accesso/PaginaRecuperoPassword.js';
import { PaginaRegistrati } from './pagine/accesso/PaginaRegistrati.js';
import { PaginaVerificaEmail } from './pagine/accesso/PaginaVerificaEmail.js';
import { PaginaAzienda } from './pagine/azienda/PaginaAzienda.js';
import { PaginaCreaAzienda } from './pagine/azienda/PaginaCreaAzienda.js';
import { PaginaDemo } from './pagine/PaginaDemo.js';
import { PaginaDueFattori } from './pagine/PaginaDueFattori.js';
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

const accesso = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_ACCESSO,
  component: PaginaAccedi,
  // `ritorno`: pagina da riaprire dopo l'accesso (solo percorsi interni). La chiave va sempre
  // restituita: la query grezza della radice si fonde con questa e altrimenti resterebbe.
  validateSearch: (search: Record<string, unknown>): { ritorno: string | undefined } => ({
    ritorno: percorsoSicuro(search['ritorno']),
  }),
});

/** Token dei link monouso ricevuti via email (validato di nuovo dall'api). */
const conToken = (search: Record<string, unknown>): { token: string | undefined } => ({
  token:
    typeof search['token'] === 'string' && /^[A-Za-z0-9._-]{16,2048}$/.test(search['token'])
      ? search['token']
      : undefined,
});

const registrati = createRoute({
  getParentRoute: () => radice,
  path: '/registrati',
  component: PaginaRegistrati,
});
const recuperoPassword = createRoute({
  getParentRoute: () => radice,
  path: '/recupero-password',
  component: PaginaRecuperoPassword,
});
const nuovaPassword = createRoute({
  getParentRoute: () => radice,
  path: '/nuova-password',
  component: PaginaNuovaPassword,
  validateSearch: conToken,
});
const verificaEmail = createRoute({
  getParentRoute: () => radice,
  path: '/verifica-email',
  component: PaginaVerificaEmail,
  validateSearch: conToken,
});

const dueFattori = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_DUE_FATTORI,
  component: PaginaDueFattori,
});

const creaAzienda = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_CREA_AZIENDA,
  component: PaginaCreaAzienda,
});

// Area di un'azienda: le pagine dei moduli stanno sotto `/t/$tenantId/` (F-125 aggiunge il
// selettore e la navigazione).
const tenant = createRoute({ getParentRoute: () => radice, path: '/t/$tenantId' });
const impostazioniAzienda = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/azienda',
  component: PaginaAzienda,
});

const alberoRotte = radice.addChildren([
  inizio,
  registri,
  nonConformita,
  documenti,
  altro,
  accesso,
  registrati,
  recuperoPassword,
  nuovaPassword,
  verificaEmail,
  dueFattori,
  creaAzienda,
  tenant.addChildren([impostazioniAzienda]),
]);

/** Crea il router; nei test si passa una memory history. */
export function creaRouter(history?: RouterHistory) {
  return createRouter({ routeTree: alberoRotte, history, defaultPreload: 'intent' });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof creaRouter>;
  }
}
