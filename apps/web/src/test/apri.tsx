import '../i18n/index.js';
import { render, screen } from '@testing-library/react';
import { createMemoryHistory } from '@tanstack/react-router';
import { vaiAllAccesso } from '../accesso.js';
import { creaQueryClient } from '../api/query.js';
import { App } from '../App.js';
import { caricaArea, NOMI_AREE } from '../aree/indice.js';
import { creaRouter } from '../router.js';

// F-267: nell'app le pagine arrivano per area, alla prima apertura. Qui si scaricano tutte prima
// che i test comincino, come quando `router.tsx` le importava: un cambio di pagina dentro un test
// resta immediato e le attese misurano la pagina, non l'import dei suoi moduli (che sotto carico
// supera i 5 secondi di `findBy…`). L'attesa e gli errori di caricamento si provano in
// `aree/aree.test.tsx`, che per questo non usa questo file.
await Promise.all(NOMI_AREE.map((area) => caricaArea(area)));

/** Monta l'app su `percorso` con una memory history e attende il titolo della pagina. */
export async function apriPagina(percorso: string) {
  const router = creaRouter(createMemoryHistory({ initialEntries: [percorso] }));
  const queryClient = creaQueryClient({ suNonAutenticato: () => vaiAllAccesso(router) });
  const risultato = render(<App router={router} queryClient={queryClient} />);
  await screen.findByRole('heading', { level: 1 });
  return { router, queryClient, ...risultato };
}
