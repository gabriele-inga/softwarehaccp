/** F-270: profilo, clienti, nuova azienda e testi legali in una finestra sopra il programma. */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from './test/apri.js';
import { ultimaRicerca } from './ultima-ricerca.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
  localStorage.setItem('haccp.cookie.visto', '1');
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const B = '4f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const azienda = (tenantId: string, ragioneSociale: string, ruolo: string) => ({
  id: tenantId,
  tenantId,
  ragioneSociale,
  statoTenant: 'attivo',
  ruolo,
  tutteLeSedi: true,
  validoAl: null,
});

function rispondi({ ruolo = 'consulente', aziende = true } = {}) {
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
          membership: aziende
            ? [azienda(A, 'Trattoria', ruolo), azienda(B, 'Bar Aurora', ruolo)]
            : [],
        }),
      );
    }
    if (u.endsWith('/contesto')) {
      return Promise.resolve(
        json({
          membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
          statoTenant: 'attivo',
          soloLettura: false,
          ruolo,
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
    if (u === '/api/v1/consulente/clienti') return Promise.resolve(json({ clienti: [] }));
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

const finestra = () => screen.queryByTestId('finestra');
async function dalMenu(voce: string) {
  fireEvent.click(await screen.findByRole('button', { name: /Menu del profilo/ }));
  fireEvent.click(await screen.findByRole('link', { name: voce }));
  return screen.findByTestId('finestra');
}

describe('finestre sopra il programma', () => {
  it('il profilo si apre dal menu sopra la pagina; Esc lo chiude e si resta dov’era', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${A}/nc?stato=tutte`);
    const prima = router.state.location.href;
    const dialogo = await dalMenu('Profilo e sicurezza');
    expect(dialogo.getAttribute('aria-label')).toBe('Profilo e sicurezza');
    expect(router.state.location.pathname).toBe(`/t/${A}/nc`);
    expect(router.state.location.search).toMatchObject({ finestra: 'profilo' });
    // La pagina sotto è ancora lì.
    expect(screen.getByRole('heading', { level: 1, name: /Non conformità/ })).toBeDefined();
    const persona = within(dialogo).getByRole('region', { name: 'Il tuo account' });
    expect(within(persona).getByText('anna@esempio.it')).toBeDefined();
    expect(within(persona).getByText('Bar Aurora')).toBeDefined();
    const esito = await axe.run(dialogo, { rules: { 'color-contrast': { enabled: false } } });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.keyDown(dialogo, { key: 'Escape' });
    await waitFor(() => {
      expect(finestra()).toBeNull();
    });
    expect(router.state.location.href).toBe(prima);
  });

  it('su desktop le sezioni del profilo si scelgono dall’indice, una alla volta', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('min-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    rispondi();
    await apriPagina(`/t/${A}?finestra=profilo`);
    const dialogo = await screen.findByTestId('finestra');
    expect(within(dialogo).getByRole('region', { name: 'Nome e cognome' })).toBeDefined();
    const indice = within(dialogo).getByRole('navigation', { name: 'Sezioni del profilo' });
    fireEvent.click(within(indice).getByRole('button', { name: 'I tuoi dati' }));
    expect(within(dialogo).queryByRole('region', { name: 'Nome e cognome' })).toBeNull();
    expect(within(dialogo).getByRole('region', { name: 'I tuoi dati' })).toBeDefined();
    expect(
      within(indice).getByRole('button', { name: 'I tuoi dati' }).getAttribute('aria-current'),
    ).toBe('true');
  });

  it('l’indirizzo diretto apre la finestra sull’ultima azienda usata', async () => {
    rispondi();
    localStorage.setItem('haccp.ultimaAzienda', B);
    const { router } = await apriPagina('/profilo');
    expect(await screen.findByTestId('finestra')).toBeDefined();
    expect(router.state.location.pathname).toBe(`/t/${B}`);
    // Aperta da un indirizzo non c'è una pagina a cui tornare: si toglie solo la finestra.
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    await waitFor(() => {
      expect(finestra()).toBeNull();
    });
    expect(router.state.location.pathname).toBe(`/t/${B}`);
    expect(router.state.location.search).not.toHaveProperty('finestra', 'profilo');
  });

  it('senza ancora un’azienda «Crea la tua azienda» resta una pagina', async () => {
    rispondi({ aziende: false });
    const { router } = await apriPagina('/crea-azienda');
    expect(await screen.findByRole('heading', { name: 'Crea la tua azienda' })).toBeDefined();
    expect(finestra()).toBeNull();
    expect(router.state.location.pathname).toBe('/crea-azienda');
  });

  it('«Crea un’altra azienda» cominciata chiede conferma prima di chiudersi', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const dialogo = await dalMenu('Crea un’altra azienda');
    fireEvent.input(within(dialogo).getByLabelText('Nome dell’azienda (ragione sociale)'), {
      target: { value: 'Bar' },
    });
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    fireEvent.click(await screen.findByRole('button', { name: 'Chiudi senza salvare' }));
    await waitFor(() => {
      expect(finestra()).toBeNull();
    });
  });

  it('«I miei clienti» solo al consulente', async () => {
    rispondi();
    await apriPagina(`/t/${A}`);
    const dialogo = await dalMenu('I miei clienti');
    expect(await within(dialogo).findByRole('heading', { name: /I miei clienti/ })).toBeDefined();
    cleanup();
    rispondi({ ruolo: 'dipendente' });
    await apriPagina(`/t/${A}`);
    fireEvent.click(await screen.findByRole('button', { name: /Menu del profilo/ }));
    expect(screen.queryByRole('link', { name: 'I miei clienti' })).toBeNull();
  });

  it('termini e privacy: solo nelle Impostazioni, in una finestra', async () => {
    rispondi({ ruolo: 'dipendente' });
    await apriPagina(`/t/${A}`);
    expect(screen.queryByRole('link', { name: 'Termini di servizio' })).toBeNull();
    cleanup();
    await apriPagina(`/t/${A}/altro`);
    fireEvent.click(await screen.findByRole('link', { name: 'Termini di servizio' }));
    const dialogo = await screen.findByTestId('finestra');
    expect(
      await within(dialogo).findByRole('heading', { level: 1, name: 'Termini di servizio' }),
    ).toBeDefined();
    expect(within(dialogo).queryByRole('link', { name: /Torna/ })).toBeNull();
    // Si trovano anche cercando nel menu.
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    await waitFor(() => {
      expect(finestra()).toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Cerca una pagina'), { target: { value: 'privacy' } });
    expect(screen.getByRole('link', { name: 'Informativa privacy' })).toBeDefined();
  });

  it('i filtri ricordati per la freccia «indietro» non comprendono la finestra', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${A}/impostazioni/fornitori?cerca=pesce`);
    await dalMenu('Profilo e sicurezza');
    await router.navigate({ to: '/t/$tenantId', params: { tenantId: A } });
    expect(ultimaRicerca(router, `/t/${A}/impostazioni/fornitori`)).toEqual({ cerca: 'pesce' });
    expect(ultimaRicerca(router, `/t/${A}`)).toBeUndefined();
    // Al prossimo accesso (tablet condiviso) non resta nulla.
    await router.navigate({ to: '/accedi', search: { ritorno: undefined } });
    expect(ultimaRicerca(router, `/t/${A}/impostazioni/fornitori`)).toBeUndefined();
  });
});
