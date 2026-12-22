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
const ETICHETTE = ['Inizio', 'Registri', 'Non conformità', 'Documenti', 'Menu'];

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
  it('F-402: indirizzo di un’azienda non accessibile ⇒ messaggio e ritorno alla propria', async () => {
    rispondi();
    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      String(url).includes(`/t/${B}/`)
        ? Promise.resolve(
            new Response(
              JSON.stringify({
                errore: { codice: 'NON_TROVATO', messaggio: 'Risorsa non trovata' },
              }),
              { status: 404, headers: { 'content-type': 'application/json' } },
            ),
          )
        : (base?.(url, init) ?? Promise.reject(new TypeError('non previsto'))),
    );
    await apriPagina(`/t/${B}/registri`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Non hai accesso a questa azienda' }),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Torna alla tua azienda' }).getAttribute('href')).toBe(
      '/',
    );
  });

  it('intestazione con l’azienda e pagina iniziale', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Trattoria da Esempio' }),
    ).toBeDefined();
    expect(within(screen.getByRole('banner')).getByText('Trattoria da Esempio')).toBeDefined();
  });

  it('barra inferiore (≤ 5 voci, solo mobile) e sidebar a sezioni (solo desktop)', async () => {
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
    // F-261: la sidebar elenca le voci delle sezioni; in fondo le impostazioni (pagina «Menu»).
    expect(etichette(sidebar)).toEqual(
      expect.arrayContaining(['Inizio', 'Registri', 'Non conformità', 'Documenti']),
    );
    expect(['Impostazioni', 'Menu']).toContain(etichette(sidebar).at(-1));
    // Barra inferiore (solo mobile): bersagli ≥ 48 px. Sidebar (solo desktop): voci compatte.
    for (const link of within(barra()).getAllByRole('link'))
      expect(link.className).toContain('min-h-16');
    for (const link of within(sidebar).getAllByRole('link'))
      expect(link.className).toContain('min-h-9');
    // I titoli delle sezioni non sono intestazioni: quelle restano delle pagine.
    expect(within(sidebar).queryAllByRole('heading')).toEqual([]);
    expect(within(sidebar).getByText('Oggi')).toBeDefined();
  });

  it('F-261: barra superiore con ricerca, notifiche e utente; il nome dell’app è nella sidebar', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const intestazione = screen.getByRole('banner');
    expect(intestazione.className).toContain('vetro-barra');
    // F-269: sotto le due barre scorre la pagina, quindi usano il vetro più pieno (il contrasto
    // delle etichette nel caso peggiore è provato in `tema.test.ts` di `@haccp/ui`).
    expect(intestazione.className).toContain('md:vetro-forte');
    expect(screen.getByTestId('barra-inferiore').className.split(' ')).toContain('vetro-forte');
    const sidebar = screen.getByRole('navigation', { name: 'Navigazione principale' });
    // F-287: il logo in SVG, versione bianca, con il nome come testo alternativo.
    const logo = within(sidebar).getByRole('img', { name: 'veloCCP' });
    expect(logo.getAttribute('src')).toContain('logo-bianco');
    expect(
      within(intestazione).getByRole('button', { name: 'Cerca in tutta l’app' }),
    ).toBeDefined();
    expect(
      await within(intestazione).findByRole('button', { name: /Menu del profilo/ }),
    ).toBeDefined();
    expect(await within(intestazione).findByRole('link', { name: /Notifiche/ })).toBeDefined();
  });

  it('voce nascosta se il permesso è “nessuno”', async () => {
    rispondi({ senza: ['documenti', 'nc'] });
    await apriPagina(`/t/${A}`);
    await waitFor(() => {
      expect(etichette(barra())).toEqual(['Inizio', 'Registri', 'Menu']);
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
    // F-269: il testo di ogni voce è solo la ragione sociale; sigla e ruolo stanno negli attributi
    // che controlli.css mostra nell'elenco.
    const voci = within(selettore).getAllByRole<HTMLOptionElement>('option');
    expect(voci.map((v) => v.textContent)).toEqual(['Trattoria da Esempio', 'Bar Aurora']);
    expect(voci.map((v) => [v.dataset.sigla, v.dataset.dettaglio])).toEqual([
      ['TE', 'Dipendente'],
      ['BA', 'Dipendente'],
    ]);
    expect(selettore.className).toContain('elenco-con-sigla');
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
    expect(within(screen.getByRole('banner')).getByRole('img', { name: 'veloCCP' })).toBeDefined();
  });

  it('F-287: nelle pagine di accesso c’è solo il logo, al centro, senza barra né utente', async () => {
    rispondi();
    await apriPagina('/recupero-password');
    expect(await screen.findByRole('heading', { level: 1 })).toBeDefined();
    const intestazione = screen.getByRole('banner');
    expect(intestazione.className).toContain('justify-center');
    expect(intestazione.className).not.toContain('bg-barra');
    // Un solo nome per i lettori di schermo: le due immagini (tema chiaro e scuro) sono mute.
    const logo = within(intestazione).getByRole('img', { name: 'veloCCP' });
    expect([...logo.querySelectorAll('img')].map((i) => i.getAttribute('alt'))).toEqual(['', '']);
    expect(within(intestazione).queryByRole('button')).toBeNull();
  });

  it('offre il collegamento per saltare al contenuto', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const salta = screen.getByRole('link', { name: 'Vai al contenuto' });
    expect(salta.getAttribute('href')).toBe('#contenuto');
    expect(screen.getByRole('main').id).toBe('contenuto');
  });

  it('«Menu» a card: un argomento per card, ricerca per nome dell’argomento, spazio usato', async () => {
    rispondi();
    await apriPagina(`/t/${A}/altro`);
    expect(await screen.findByRole('heading', { level: 2, name: 'Impostazioni' })).toBeDefined();
    // F-265: ogni argomento è una regione con titolo, descrizione e le sue pagine.
    const persone = screen.getByRole('region', { name: 'Persone' });
    expect(within(persone).getByText(/Chi accede e con quale ruolo/)).toBeDefined();
    expect(within(persone).getByRole('link', { name: 'Persone' })).toBeDefined();
    expect(within(persone).getByRole('link', { name: 'Dispositivi condivisi' })).toBeDefined();
    expect(screen.getByRole('region', { name: 'Azienda' })).toBeDefined();
    // 1,5 MB su 5 GB: la quota non si arrotonda a «0 %».
    expect(await screen.findByText('Usato meno dell’1 % dello spazio del piano.')).toBeDefined();

    // Il nome dell'argomento porta tutta la sua card, anche le pagine che non lo contengono.
    fireEvent.change(screen.getByLabelText('Cerca una pagina'), { target: { value: 'persone' } });
    expect(
      within(screen.getByRole('region', { name: 'Persone' })).getByRole('link', {
        name: 'Dispositivi condivisi',
      }),
    ).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Azienda' })).toBeNull();

    // Il nome di una pagina lascia solo quella riga.
    fireEvent.change(screen.getByLabelText('Cerca una pagina'), {
      target: { value: 'planimetrie' },
    });
    const sedi = screen.getByRole('region', { name: 'Sedi e locali' });
    expect(
      within(sedi)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Planimetrie e flussi']);

    fireEvent.change(screen.getByLabelText('Cerca una pagina'), { target: { value: 'zzz' } });
    expect(screen.getByText('Nessuna pagina con questo nome.')).toBeDefined();
  });

  it('«Menu»: dati dell’azienda se consentiti; profilo e uscita nel menu del profilo', async () => {
    rispondi({ senza: ['anagrafica'] });
    const { router } = await apriPagina(`/t/${A}/altro`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Menu' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Dati dell’azienda' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Profilo e sicurezza' })).toBeNull();
    // F-132: spazio usato rispetto al limite del piano.
    expect(await screen.findByText('Spazio per i file dell’azienda: 1,5 MB di 5 GB')).toBeDefined();

    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      String(url) === '/api/v1/auth/logout'
        ? Promise.resolve(new Response(null, { status: 204 }))
        : (base?.(url, init) ?? Promise.reject(new TypeError('x'))),
    );
    fireEvent.click(await screen.findByRole('button', { name: /Menu del profilo/ }));
    expect(screen.getByRole('link', { name: 'Profilo e sicurezza' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Esci' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/accedi');
    });
  });
});
