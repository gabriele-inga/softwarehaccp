/** F-292: i nomi delle pagine nei passi sono collegamenti e la guida resta accanto al programma. */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriGuidaAccanto, dimenticaGuidaAccanto, type GuidaAccanto } from '../../guida/accanto.js';
import { GUIDA } from '../../i18n/it/guida/indice.js';
import { it as testi } from '../../i18n/it.js';
import type { ContestoMenu } from '../../menu.js';
import { apriPagina } from '../../test/apri.js';
import { PAGINE_MENU, paginaDelNome, siPuoAprire } from './collegamenti.js';
import { pezzi, type Traduci } from '../../componenti/nomi-interfaccia.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
  localStorage.setItem('haccp.cookie.visto', '1');
  sessionStorage.clear();
  dimenticaGuidaAccanto();
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

function rispondi(livello = 'gestione') {
  fetchFinto.mockImplementation((url) => {
    const u = String(url);
    if (u === '/api/v1/me') {
      return Promise.resolve(
        json({
          utente: {
            id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
            email: 'anna@esempio.it',
            nome: 'Anna',
            cognome: 'Rossi',
            emailVerificata: true,
          },
          membership: [
            {
              id: A,
              tenantId: A,
              ragioneSociale: 'Trattoria',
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
            FUNZIONALITA.map((f) => [f, { livello, approvazione: false }]),
          ),
          capacita: [],
          piano: 'base',
          funzioni: [],
          limiti: { sedi: 1, storageGb: 5 },
        }),
      );
    }
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

/** Schermo largo: tutte le media query `min-width` valgono. */
function schermoLargo() {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('min-width'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const salvata = (): GuidaAccanto | null =>
  JSON.parse(sessionStorage.getItem('haccp.guidaAccanto') ?? 'null') as GuidaAccanto | null;

/** Il primo passo di «Controlli di oggi»: «Apri Controlli di oggi.» */
async function passoApri(dentro: HTMLElement) {
  const link = await within(dentro).findAllByRole('link', { name: 'Controlli di oggi' });
  const nelPasso = link.find((l) => l.closest('ol'));
  if (!nelPasso) throw new Error('manca il collegamento nel passo');
  return nelPasso;
}

describe('collegamenti nei passi', () => {
  it('il nome di una pagina porta alla pagina vera dell’azienda aperta', async () => {
    rispondi();
    await apriPagina(`/t/${A}/nc?finestra=guida&argomento=oggi-controlli`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    const link = await passoApri(guida);
    expect(link.getAttribute('href')).toBe(`/t/${A}/oggi`);
    // Pulsanti e stati restano in grassetto, senza collegamento.
    const stato = within(guida).getAllByText('Da fare')[0];
    expect(stato?.tagName).toBe('STRONG');
    expect(stato?.closest('a')).toBeNull();
    expect(within(guida).getByText(/I nomi sottolineati aprono quella pagina/)).toBeDefined();
  });

  it('chi non può aprire la pagina vede il nome senza collegamento, con il motivo', async () => {
    rispondi('nessuno');
    await apriPagina(`/t/${A}/altro?finestra=guida&argomento=oggi-controlli`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    await within(guida).findByText(/questa parte non si apre/);
    expect(guida.querySelector('[data-collegamento-guida]')).toBeNull();
    const passo = guida.querySelector('ol li');
    const nome = passo
      ? within(passo as HTMLElement).getByText('Controlli di oggi', {
          exact: false,
          selector: 'strong',
        })
      : undefined;
    expect(nome?.tagName).toBe('STRONG');
    expect(nome?.textContent).toContain('non disponibile per te');
  });
});

describe('guida accanto al programma', () => {
  it('su telefono: la pagina si apre e resta la barra «Torna alla guida», fino a «Chiudi»', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${A}/nc?finestra=guida&argomento=oggi-controlli`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    fireEvent.click(await passoApri(guida));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/oggi`);
    });
    expect(screen.queryByTestId('finestra')).toBeNull();
    const barra = await screen.findByRole('region', { name: 'Guida accanto al programma' });
    expect(within(barra).getByText('Controlli di oggi')).toBeDefined();
    expect(salvata()).toMatchObject({ tenantId: A, argomento: 'oggi-controlli', passo: '0-0' });

    // Cambiando pagina nel programma la barra resta.
    await router.navigate({ to: '/t/$tenantId/altro', params: { tenantId: A } });
    fireEvent.click(
      within(await screen.findByRole('region', { name: 'Guida accanto al programma' })).getByRole(
        'link',
        { name: /Torna alla guida/ },
      ),
    );
    const riaperta = await screen.findByRole('dialog', { name: 'Guida' });
    await within(riaperta).findByRole('heading', { name: 'Controlli di oggi' });
    expect(router.state.location.search).toMatchObject({
      finestra: 'guida',
      argomento: 'oggi-controlli',
    });
    // Il passo da cui si è partiti è segnato.
    const passo = (await passoApri(riaperta)).closest('li');
    expect(passo?.getAttribute('aria-current')).toBe('step');
    expect(passo?.textContent).toContain('Sei a questo passo');

    // Chiudendo la finestra si torna al programma e la barra c'è ancora.
    fireEvent.keyDown(riaperta, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('finestra')).toBeNull();
    });
    expect(router.state.location.pathname).toBe(`/t/${A}/altro`);
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Guida accanto al programma' })).getByRole(
        'button',
        { name: 'Chiudi la guida' },
      ),
    );
    expect(screen.queryByTestId('guida-accanto')).toBeNull();
    expect(salvata()).toBeNull();
  });

  it('su computer: la guida passa in un pannello a destra e ci resta cambiando pagina', async () => {
    schermoLargo();
    rispondi();
    const { router } = await apriPagina(`/t/${A}/nc?finestra=guida&argomento=oggi-controlli`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    fireEvent.click(await passoApri(guida));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/oggi`);
    });
    expect(screen.queryByTestId('finestra')).toBeNull();
    const pannello = await screen.findByRole('complementary', {
      name: 'Guida accanto al programma',
    });
    await within(pannello).findByRole('heading', { name: 'Controlli di oggi' });
    const passo = (await passoApri(pannello)).closest('li');
    expect(passo?.getAttribute('aria-current')).toBe('step');

    // Nel pannello si passa da un argomento all'altro senza toccare l'indirizzo.
    fireEvent.click(within(pannello).getByRole('button', { name: /^Successivo:/ }));
    await waitFor(() => {
      expect(salvata()?.argomento).not.toBe('oggi-controlli');
    });
    expect(router.state.location.search).not.toHaveProperty('argomento');

    await router.navigate({ to: '/t/$tenantId/altro', params: { tenantId: A } });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/altro`);
    });
    const ancora = screen.getByRole('complementary', { name: 'Guida accanto al programma' });

    // «Apri a tutta pagina» riapre la finestra sullo stesso argomento.
    fireEvent.click(within(ancora).getByRole('link', { name: 'Apri a tutta pagina' }));
    await screen.findByRole('dialog', { name: 'Guida' });
    expect(router.state.location.search).toMatchObject({
      finestra: 'guida',
      argomento: salvata()?.argomento,
    });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Guida' }), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('finestra')).toBeNull();
    });

    fireEvent.click(
      within(screen.getByRole('complementary', { name: 'Guida accanto al programma' })).getByRole(
        'button',
        { name: 'Chiudi la guida' },
      ),
    );
    expect(screen.queryByTestId('guida-accanto')).toBeNull();
  });

  it('resta dopo un ricaricamento e non si mostra in un’altra azienda', async () => {
    rispondi();
    sessionStorage.setItem(
      'haccp.guidaAccanto',
      JSON.stringify({ tenantId: A, argomento: 'oggi-controlli', titolo: 'Controlli di oggi' }),
    );
    dimenticaGuidaAccanto();
    await apriPagina(`/t/${A}/altro`);
    expect(await screen.findByRole('region', { name: 'Guida accanto al programma' })).toBeDefined();
    cleanup();
    apriGuidaAccanto({ tenantId: 'altra-azienda', argomento: 'oggi-controlli' });
    await apriPagina(`/t/${A}/altro`);
    expect(screen.queryByTestId('guida-accanto')).toBeNull();
    cleanup();
    // Un dato rovinato non rompe il programma.
    sessionStorage.setItem('haccp.guidaAccanto', '{"tenantId":3');
    dimenticaGuidaAccanto();
    await apriPagina(`/t/${A}/altro`);
    expect(screen.queryByTestId('guida-accanto')).toBeNull();
  });
});

describe('quali nomi sono pagine', () => {
  const t: Traduci = (chiave) => {
    const [sezione = '', percorso = ''] = chiave.split(':');
    const valore = [sezione, ...percorso.split('.')].reduce<unknown>(
      (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined),
      testi,
    );
    return typeof valore === 'string' ? valore : chiave;
  };
  const pagina = (testo: string) => {
    const [pezzo] = pezzi(testo, t);
    return pezzo ? paginaDelNome(pezzo) : undefined;
  };

  it('etichette del menu, Inizio, Menu e nomi che danno il titolo a un argomento', () => {
    expect(pagina('[[menu:pagine.controlliOggi]]')).toBe('/t/$tenantId/oggi');
    expect(pagina('[[altro:lotti]]')).toBe('/t/$tenantId/lotti');
    expect(pagina('[[nav:altro]]')).toBe('/t/$tenantId/altro');
    expect(pagina('[[nav:inizio]]')).toBe('/t/$tenantId');
    expect(pagina('[[menu:voci.calendario]]')).toBe('/t/$tenantId/calendario');
    expect(pagina('[[ricette:titolo]]')).toBe('/t/$tenantId/impostazioni/ricette');
    // Pulsanti, stati e testo normale non sono pagine.
    expect(pagina('[[oggi:daFare]]')).toBeUndefined();
    expect(pagina('[[etichette:salva]]')).toBeUndefined();
    expect(pagina('Controlli di oggi')).toBeUndefined();
  });

  it('ogni etichetta del menu indica una pagina sola', () => {
    const etichette = PAGINE_MENU.map((p) => p.etichetta);
    expect(etichette.filter((e, i) => etichette.indexOf(e) !== i)).toEqual([]);
  });

  it('ogni argomento che parla di una pagina ha almeno un collegamento', () => {
    const senza = GUIDA.flatMap((a) => a.articoli)
      .filter((articolo) => articolo.pagine.length > 0)
      .filter(
        (articolo) =>
          !articolo.procedure
            .flatMap((p) => p.passi)
            .concat(articolo.intro, articolo.daSapere)
            .some((testo) => pezzi(testo, t).some((p) => paginaDelNome(p))),
      )
      .map((articolo) => articolo.id);
    expect(senza).toEqual([]);
  });

  it('i permessi sono quelli del menu; Inizio e Menu si aprono sempre', () => {
    const contesto = (livello: string): ContestoMenu => ({
      permessi: Object.fromEntries(
        FUNZIONALITA.map((f) => [f, { livello }]),
      ) as ContestoMenu['permessi'],
      capacita: [],
      funzioni: [],
    });
    expect(siPuoAprire('/t/$tenantId/oggi', contesto('scrittura'))).toBe(true);
    expect(siPuoAprire('/t/$tenantId/oggi', contesto('lettura'))).toBe(false);
    expect(siPuoAprire('/t/$tenantId/registri', contesto('lettura'))).toBe(true);
    expect(siPuoAprire('/t/$tenantId/registri', contesto('nessuno'))).toBe(false);
    expect(siPuoAprire('/t/$tenantId/altro', contesto('nessuno'))).toBe(true);
    // Finché i permessi non sono arrivati non si promette niente.
    expect(siPuoAprire('/t/$tenantId/altro', undefined)).toBe(false);
  });
});
