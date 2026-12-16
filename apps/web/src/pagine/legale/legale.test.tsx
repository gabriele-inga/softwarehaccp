/** Pagine informative e privacy segnaposto (F-083). */
import axe from 'axe-core';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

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
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

function rispondi(subResponsabili: unknown[]) {
  fetchFinto.mockImplementation((url) => {
    const u = String(url);
    if (u === '/api/v1/info/legali') return Promise.resolve(json({ subResponsabili }));
    // Pagina pubblica: senza sessione non deve portare all'accesso.
    if (u === '/api/v1/me')
      return Promise.resolve(json({ errore: { codice: 'NON_AUTENTICATO', messaggio: 'x' } }, 401));
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

describe('pagine legali', () => {
  it('privacy: segnaposto evidente, sub-responsabili configurati, avviso dei cookie tecnici', async () => {
    rispondi([{ nome: 'Fornitore A', servizio: 'Hosting', paese: 'Italia' }]);
    const { router } = await apriPagina('/privacy');
    expect(screen.getByRole('heading', { level: 1, name: 'Informativa privacy' })).toBeDefined();
    expect(screen.getByRole('note').textContent).toContain('DA VALIDARE CON UN LEGALE');
    expect(await screen.findByText('Fornitore A — Hosting (Italia)')).toBeDefined();
    expect(router.state.location.pathname).toBe('/privacy');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ho capito' }));
    expect(screen.queryByRole('button', { name: 'Ho capito' })).toBeNull();
    expect(localStorage.getItem('haccp.cookie.visto')).toBe('1');
  });

  it('privacy senza sub-responsabili configurati; niente collegamenti legali in fondo alla pagina', async () => {
    rispondi([]);
    localStorage.setItem('haccp.cookie.visto', '1');
    await apriPagina('/privacy');
    expect(await screen.findByText(/Elenco non ancora configurato/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Ho capito' })).toBeNull();
    cleanup();
    await apriPagina('/termini');
    expect(screen.getByRole('heading', { level: 1, name: 'Termini di servizio' })).toBeDefined();
    expect(screen.getByText(/restano responsabili dell’autocontrollo/)).toBeDefined();
    // F-270: stanno solo nelle Impostazioni (e accanto all'invio, dove si accettano).
    expect(screen.queryByRole('link', { name: 'Informativa privacy' })).toBeNull();
  });
});
