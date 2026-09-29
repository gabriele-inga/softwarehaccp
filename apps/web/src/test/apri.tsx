import '../i18n/index.js';
import { render, screen } from '@testing-library/react';
import { createMemoryHistory } from '@tanstack/react-router';
import { vaiAllAccesso } from '../accesso.js';
import { creaQueryClient } from '../api/query.js';
import { App } from '../App.js';
import { creaRouter } from '../router.js';

/** Monta l'app su `percorso` con una memory history e attende il titolo della pagina. */
export async function apriPagina(percorso: string) {
  const router = creaRouter(createMemoryHistory({ initialEntries: [percorso] }));
  const queryClient = creaQueryClient({ suNonAutenticato: () => vaiAllAccesso(router) });
  const risultato = render(<App router={router} queryClient={queryClient} />);
  await screen.findByRole('heading', { level: 1 });
  return { router, queryClient, ...risultato };
}
