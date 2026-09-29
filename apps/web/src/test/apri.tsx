import '../i18n/index.js';
import { render, screen } from '@testing-library/react';
import { createMemoryHistory } from '@tanstack/react-router';
import { App } from '../App.js';
import { creaRouter } from '../router.js';

/** Monta l'app su `percorso` con una memory history e attende il titolo della pagina. */
export async function apriPagina(percorso: string) {
  const router = creaRouter(createMemoryHistory({ initialEntries: [percorso] }));
  const risultato = render(<App router={router} />);
  await screen.findByRole('heading', { level: 1 });
  return { router, ...risultato };
}
