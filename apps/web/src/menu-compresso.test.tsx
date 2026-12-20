/** F-294: menu laterale del computer compresso (solo icone) e riaperto, con la scelta ricordata. */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHIAVE_MENU_COMPRESSO, leggiMenuCompresso, salvaMenuCompresso } from './menu-compresso.js';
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

const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), { headers: { 'content-type': 'application/json' } });

function rispondi() {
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
          membership: [
            {
              id: '110c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              tenantId: A,
              ragioneSociale: 'Trattoria da Esempio',
              statoTenant: 'attivo',
              ruolo: 'dipendente',
              tutteLeSedi: true,
              validoAl: null,
            },
          ],
        }),
      );
    }
    if (u.endsWith('/contesto')) {
      return Promise.resolve(
        json({
          membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
          statoTenant: 'attivo',
          soloLettura: false,
          ruolo: 'dipendente',
          sedi: '*',
          permessi: Object.fromEntries(
            FUNZIONALITA.map((f) => [f, { livello: 'lettura', approvazione: false }]),
          ),
          capacita: [],
          piano: 'base',
          funzioni: [],
          limiti: { sedi: 1, storageGb: 5 },
        }),
      );
    }
    if (u.endsWith('/sedi')) return Promise.resolve(json({ sedi: [] }));
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

/** Come su computer: `useDesktop` legge `matchMedia`. */
function suDesktop() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
}

const menu = () => screen.getByRole('navigation', { name: 'Navigazione principale' });
const classiDi = (el: HTMLElement) => el.className.split(' ');

describe('preferenza del menu compresso', () => {
  it('aperto finché non si sceglie; la scelta resta nel browser', () => {
    expect(leggiMenuCompresso()).toBe(false);
    salvaMenuCompresso(true);
    expect(localStorage.getItem(CHIAVE_MENU_COMPRESSO)).toBe('1');
    expect(leggiMenuCompresso()).toBe(true);
    salvaMenuCompresso(false);
    expect(localStorage.getItem(CHIAVE_MENU_COMPRESSO)).toBeNull();
    expect(leggiMenuCompresso()).toBe(false);
  });
});

describe('menu laterale comprimibile', () => {
  it('aperto: pulsante «Comprimi il menu», logo intero e nomi delle voci scritti', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const pulsante = within(menu()).getByRole('button', { name: 'Comprimi il menu' });
    expect(pulsante.getAttribute('aria-expanded')).toBe('true');
    expect(classiDi(menu())).toContain('md:w-72');
    expect(within(menu()).getByRole('img', { name: 'veloCCP' }).getAttribute('src')).toContain(
      'logo-bianco',
    );
    const registri = await within(menu()).findByRole('link', { name: 'Registri' });
    expect(within(registri).getByText('Registri').className).not.toContain('sr-only');
    expect(within(menu()).getByText('Oggi').className).not.toContain('sr-only');
  });

  it('comprimi e riapri con lo stesso pulsante; la scelta è salvata', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    await within(menu()).findByRole('link', { name: 'Registri' });
    const pulsante = within(menu()).getByRole('button', { name: 'Comprimi il menu' });
    fireEvent.click(pulsante);

    // Lo stesso elemento cambia nome: il focus e il puntatore restano dove sono.
    expect(within(menu()).getByRole('button', { name: 'Apri il menu' })).toBe(pulsante);
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem(CHIAVE_MENU_COMPRESSO)).toBe('1');
    expect(classiDi(menu())).toContain('md:w-17');
    expect(classiDi(menu())).not.toContain('md:w-72');
    // Solo il simbolo al posto del logo intero, sempre con il nome del prodotto.
    // (80×68: il file è piccolo e Vite lo mette nella pagina, il nome non resta nell'indirizzo.)
    expect(within(menu()).getByRole('img', { name: 'veloCCP' }).getAttribute('width')).toBe('80');
    // Le voci restano collegamenti con il loro nome, ora solo per i lettori di schermo.
    for (const nome of ['Inizio', 'Registri', 'Non conformità', 'Documenti']) {
      const voce = within(menu()).getByRole('link', { name: nome });
      expect(within(voce).getByText(nome).className).toBe('sr-only');
      expect(classiDi(voce)).toContain('justify-center');
    }
    expect(within(menu()).getByText('Oggi').className).toBe('sr-only');

    fireEvent.click(pulsante);
    expect(within(menu()).getByRole('button', { name: 'Comprimi il menu' })).toBe(pulsante);
    expect(localStorage.getItem(CHIAVE_MENU_COMPRESSO)).toBeNull();
    expect(classiDi(menu())).toContain('md:w-72');
  });

  it('la scelta vale alla visita successiva e la voce attiva resta evidenziata', async () => {
    localStorage.setItem(CHIAVE_MENU_COMPRESSO, '1');
    rispondi();
    await apriPagina(`/t/${A}/registri`);
    expect(within(menu()).getByRole('button', { name: 'Apri il menu' })).toBeDefined();
    expect(classiDi(menu())).toContain('md:w-17');
    const registri = await within(menu()).findByRole('link', { name: 'Registri' });
    await waitFor(() => {
      expect(registri.getAttribute('aria-current')).toBe('page');
    });
    expect(classiDi(registri)).toContain('bg-barra-testo/15');
    expect(
      within(menu()).getByRole('link', { name: 'Documenti' }).hasAttribute('aria-current'),
    ).toBe(false);
  });

  it('il passaggio è animato ma fermo con «riduci movimento»; il telefono non cambia', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    expect(classiDi(menu())).toEqual(
      expect.arrayContaining(['transition-[width]', 'motion-reduce:transition-none', 'hidden']),
    );
    expect(screen.getByRole('navigation', { name: 'Navigazione rapida' }).className).toContain(
      'md:hidden',
    );
  });

  it('su computer, compresso: la sigla dice l’azienda attiva e riapre il menu', async () => {
    suDesktop();
    localStorage.setItem(CHIAVE_MENU_COMPRESSO, '1');
    rispondi();
    await apriPagina(`/t/${A}`);
    const sigla = await within(menu()).findByRole('button', {
      name: 'Azienda attiva: Trattoria da Esempio. Apri il menu',
    });
    expect(sigla.textContent).toBe('TE');
    fireEvent.click(sigla);
    expect(within(menu()).getByRole('button', { name: 'Comprimi il menu' })).toBeDefined();
    expect(within(menu()).queryByRole('button', { name: /Azienda attiva/ })).toBeNull();
  });
});
