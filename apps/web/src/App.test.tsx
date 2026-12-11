/** Shell (F-006) con selettore azienda e navigazione filtrata dai permessi (F-125). */
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOCI_NAVIGAZIONE } from './navigazione.js';
import { apriPagina } from './test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const B = '4f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const ETICHETTE = ['Inizio', 'Registri', 'Non conformità', 'Documenti', 'Altro'];

const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), { headers: { 'content-type': 'application/json' } });

const membership = (tenantId: string, ragioneSociale: string) => ({
  id: tenantId.replace('3f', '11').replace('4f', '22'),
  tenantId,
  ragioneSociale,
  statoTenant: 'attivo',
  ruolo: 'dipendente',
  tutteLeSedi: true,
  validoAl: null,
});

const contesto = (senza: Funzionalita[] = []) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'dipendente',
  sedi: '*',
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      { livello: senza.includes(f) ? 'nessuno' : 'lettura', approvazione: false },
    ]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});

function rispondi({
  aziende = [membership(A, 'Trattoria da Esempio')],
  senza = [] as Funzionalita[],
} = {}) {
  fetchFinto.mockImplementation((url) => {
    const u = String(url);
    if (u === '/api/v1/me') {
      return Promise.resolve(
        json({
          utente: {
            id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
            email: 'a@b.it',
            nome: 'Anna',
            cognome: null,
            emailVerificata: true,
          },
          membership: aziende,
          dueFattori: { richiesta: false, attiva: false },
        }),
      );
    }
    if (u.endsWith('/contesto')) return Promise.resolve(json(contesto(senza)));
    if (u.endsWith('/file/spazio'))
      return Promise.resolve(json({ usatoByte: 1536 * 1024, limiteByte: 5 * 1024 ** 3 }));
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

const barra = () => screen.getByRole('navigation', { name: 'Navigazione rapida' });
const etichette = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .map((l) => l.textContent);

describe('Shell dell’azienda', () => {
  it('intestazione con l’azienda e pagina iniziale', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Trattoria da Esempio' }),
    ).toBeDefined();
    expect(within(screen.getByRole('banner')).getByText('Trattoria da Esempio')).toBeDefined();
  });

  it('barra inferiore (≤ 5 voci, solo mobile) e sidebar (solo desktop) con le stesse voci', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    expect(VOCI_NAVIGAZIONE.length).toBeLessThanOrEqual(5);
    await waitFor(() => {
      expect(etichette(barra())).toEqual(ETICHETTE);
    });
    expect(barra().className).toContain('md:hidden');
    const sidebar = screen.getByRole('navigation', { name: 'Navigazione principale' });
    expect(sidebar.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(sidebar.className).toContain('md:flex');
    expect(etichette(sidebar)).toEqual(ETICHETTE);
    // Barra inferiore (solo mobile): bersagli ≥ 48 px. Sidebar (solo desktop): voci compatte.
    for (const link of within(barra()).getAllByRole('link'))
      expect(link.className).toContain('min-h-16');
    for (const link of within(sidebar).getAllByRole('link'))
      expect(link.className).toContain('min-h-10');
    // F-200: "Altro" sta in fondo alla sidebar, separata dalle sezioni operative.
    expect(within(sidebar).getByRole('link', { name: 'Altro' }).className).toContain('mt-auto');
    expect(within(sidebar).getByRole('link', { name: 'Registri' }).className).not.toContain(
      'mt-auto',
    );
  });

  it('F-200: barra superiore scura con il nome dell’app, ispezione e notifiche', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const intestazione = screen.getByRole('banner');
    expect(intestazione.className).toContain('bg-barra');
    expect(intestazione.querySelector('p')?.textContent).toBe('Registri HACCP');
    expect(await within(intestazione).findByRole('link', { name: /Notifiche/ })).toBeDefined();
  });

  it('voce nascosta se il permesso è “nessuno”', async () => {
    rispondi({ senza: ['documenti', 'nc'] });
    await apriPagina(`/t/${A}`);
    await waitFor(() => {
      expect(etichette(barra())).toEqual(['Inizio', 'Registri', 'Altro']);
    });
  });

  it('segna la voce attiva e naviga tra le sezioni dell’azienda', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${A}`);
    await waitFor(() => {
      expect(etichette(barra())).toEqual(ETICHETTE);
    });
    expect(within(barra()).getByRole('link', { name: 'Inizio' }).getAttribute('aria-current')).toBe(
      'page',
    );
    fireEvent.click(within(barra()).getByRole('link', { name: 'Registri' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Registri' })).toBeDefined();
    expect(router.state.location.pathname).toBe(`/t/${A}/registri`);
    expect(
      within(barra()).getByRole('link', { name: 'Registri' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('cambio azienda ⇒ URL e contesto aggiornati; ricordata per il prossimo ingresso', async () => {
    rispondi({ aziende: [membership(A, 'Trattoria da Esempio'), membership(B, 'Bar Aurora')] });
    const { router } = await apriPagina(`/t/${A}`);
    const selettore = await screen.findByRole('combobox', { name: 'Azienda' });
    fireEvent.change(selettore, { target: { value: B } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Bar Aurora' })).toBeDefined();
    expect(router.state.location.pathname).toBe(`/t/${B}`);
    await waitFor(() => {
      expect(fetchFinto.mock.calls.some(([u]) => String(u) === `/api/v1/t/${B}/contesto`)).toBe(
        true,
      );
    });

    cleanup();
    const secondo = await apriPagina('/');
    await waitFor(() => {
      expect(secondo.router.state.location.pathname).toBe(`/t/${B}`);
    });
  });

  it('fuori da un’azienda niente navigazione; pagina non trovata dentro la shell', async () => {
    rispondi();
    await apriPagina('/inesistente');
    expect(screen.getByRole('heading', { level: 1, name: 'Pagina non trovata' })).toBeDefined();
    expect(screen.queryByRole('navigation', { name: 'Navigazione rapida' })).toBeNull();
    expect(within(screen.getByRole('banner')).getByText('Registri HACCP')).toBeDefined();
  });

  it('offre il collegamento per saltare al contenuto', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const salta = screen.getByRole('link', { name: 'Vai al contenuto' });
    expect(salta.getAttribute('href')).toBe('#contenuto');
    expect(screen.getByRole('main').id).toBe('contenuto');
  });

  it('“Altro”: dati dell’azienda se consentiti, uscita dall’account', async () => {
    rispondi({ senza: ['anagrafica'] });
    const { router } = await apriPagina(`/t/${A}/altro`);
    expect(await screen.findByRole('link', { name: 'Profilo e sicurezza' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Dati dell’azienda' })).toBeNull();
    // F-132: spazio usato rispetto al limite del piano.
    expect(await screen.findByText('Spazio per i file dell’azienda: 1,5 MB di 5 GB')).toBeDefined();

    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      String(url) === '/api/v1/auth/logout'
        ? Promise.resolve(new Response(null, { status: 204 }))
        : (base?.(url, init) ?? Promise.reject(new TypeError('x'))),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Esci' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/accedi');
    });
  });
});
