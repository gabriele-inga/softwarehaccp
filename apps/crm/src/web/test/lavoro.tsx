/** Prove del lavoro commerciale: un pezzo di pagina montato da solo e risposte finte di F-350. */
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { ElencoPromemoria, EtichettaUsata, Nota, Promemoria } from '../api/lavoro.js';
import { creaQueryClient } from '../api/query.js';
import { OGGI } from './aziende.js';
import { ID, ID_OPERATORE, NOME } from './scheda.js';

export const ID_ALTRO = '00000000-0000-4000-8000-0000000000a2';

export const OPERATORI = {
  corpo: {
    operatori: [
      { id: ID_OPERATORE, nome: 'Operatore Uno', attivo: true },
      { id: ID_ALTRO, nome: 'Operatore Due', attivo: true },
      { id: '00000000-0000-4000-8000-0000000000a3', nome: 'Operatore Tre', attivo: false },
    ],
  },
};

export const nota = (campi: Partial<Nota> = {}): Nota => ({
  id: 'n1',
  tipo: 'telefonata',
  testo: 'Ha chiamato il titolare.',
  autore: { id: ID_OPERATORE, nome: 'Operatore Uno' },
  creataIl: '2026-12-20T09:30:00.000Z',
  modificataIl: null,
  modificataDa: null,
  versione: 1,
  ...campi,
});
export const note = (elenco: Nota[], altre = false) => ({ corpo: { note: elenco, altre } });

export const promemoria = (campi: Partial<Promemoria> = {}): Promemoria => ({
  id: 'p1',
  azienda: { id: ID, nome: NOME },
  titolo: 'Richiamare il titolare',
  scadenza: OGGI,
  stato: 'aperto',
  assegnatario: { id: ID_OPERATORE, nome: 'Operatore Uno', attivo: true },
  completatoIl: null,
  completatoDa: null,
  versione: 1,
  ...campi,
});
export const elencoPromemoria = (elenco: Promemoria[], altri = false) => ({
  corpo: { promemoria: elenco, altri, oggi: OGGI } satisfies ElencoPromemoria,
});

/** Le due letture che la scheda fa all'apertura, senza niente dentro. */
export const LAVORO_VUOTO = {
  [`GET /api/aziende/${ID}/note`]: note([]),
  [`GET /api/promemoria?aziendaId=${ID}`]: elencoPromemoria([]),
};

export const etichettaUsata = (campi: Partial<EtichettaUsata> = {}): EtichettaUsata => ({
  id: 'e1',
  nome: 'Catena',
  colore: 'info',
  aziende: 3,
  ...campi,
});

export const rifiuto = (stato: number, codice: string) => ({
  stato,
  corpo: { errore: { codice, messaggio: 'non si mostra' } },
});

/** Monta un pezzo di pagina sulla scheda di un'azienda; le altre pagine sono vuote. */
export function monta(pezzo: ReactNode) {
  const queryClient = creaQueryClient({
    // Come nell'app: si toglie tutto dalla memoria e si va all'accesso.
    suSessioneFinita: () => {
      queryClient.clear();
      void router.navigate({ to: '/accedi' } as never);
    },
  });
  const radice = createRootRoute({ component: Outlet });
  const scheda = createRoute({
    getParentRoute: () => radice,
    path: '/aziende/$id',
    component: () => pezzo,
  });
  const altre = ['/', '/impostazioni', '/accedi'].map((path) =>
    createRoute({ getParentRoute: () => radice, path, component: () => <p>{path}</p> }),
  );
  const router = createRouter({
    routeTree: radice.addChildren([scheda, ...altre]),
    history: createMemoryHistory({ initialEntries: [`/aziende/${ID}`] }),
  });
  const reso = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return { ...reso, queryClient, vai: (to: string) => router.navigate({ to } as never) };
}
