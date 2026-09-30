/** Avviso "email non confermata" nella shell e reinvio del link (F-129). */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchFinto));
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const errore = (status: number, codice: string) =>
  json({ errore: { codice, messaggio: 'x' } }, status);

const me = (emailVerificata: boolean) => ({
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'anna@esempio.it',
    nome: 'Anna',
    cognome: null,
    emailVerificata,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: '2b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      ragioneSociale: 'Trattoria da Esempio',
      statoTenant: 'attivo',
      ruolo: 'admin',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
});

/** Risponde a `/me` e a `/auth/email/reinvia` con risposte nuove a ogni chiamata. */
function rispondi(risposte: { me: () => Response; reinvia?: () => Response }) {
  fetchFinto.mockImplementation((url) => {
    const percorso = String(url);
    if (percorso === '/api/v1/me') return Promise.resolve(risposte.me());
    if (percorso === '/api/v1/auth/email/reinvia' && risposte.reinvia) {
      return Promise.resolve(risposte.reinvia());
    }
    return Promise.reject(new TypeError('non previsto'));
  });
}

const chiamate = (percorso: string) =>
  fetchFinto.mock.calls.filter(([url]) => String(url) === `/api/v1${percorso}`);

const pulsanteReinvio = () => screen.findByRole('button', { name: 'Invia di nuovo' });

describe('avviso email non confermata', () => {
  it('compare se l’email non è confermata e reinvia il link', async () => {
    rispondi({ me: () => json(me(false)), reinvia: () => new Response(null, { status: 204 }) });
    await apriPagina('/');
    expect(await screen.findByText(/Non hai ancora confermato/)).toBeDefined();

    fireEvent.click(await pulsanteReinvio());
    expect((await screen.findByRole('status')).textContent).toMatch(/vale 24 ore/);
    const [[, init] = []] = chiamate('/auth/email/reinvia');
    expect(init?.method).toBe('POST');
    expect(screen.queryByRole('button', { name: 'Invia di nuovo' })).toBeNull();
  });

  it('non compare con l’email confermata', async () => {
    rispondi({ me: () => json(me(true)) });
    await apriPagina('/');
    await waitFor(() => {
      expect(chiamate('/me')).toHaveLength(1);
    });
    expect(screen.queryByTestId('avviso-email-non-confermata')).toBeNull();
  });

  it('senza sessione non compare e non porta all’accesso', async () => {
    rispondi({ me: () => errore(401, 'NON_AUTENTICATO') });
    const { router } = await apriPagina('/registri');
    await waitFor(() => {
      expect(chiamate('/me')).toHaveLength(1);
    });
    expect(screen.queryByTestId('avviso-email-non-confermata')).toBeNull();
    expect(router.state.location.pathname).toBe('/registri');
  });

  it('se nel frattempo è stata confermata, l’avviso sparisce', async () => {
    let verificata = false;
    rispondi({
      me: () => json(me(verificata)),
      reinvia: () => {
        verificata = true;
        return errore(409, 'EMAIL_GIA_VERIFICATA');
      },
    });
    await apriPagina('/');
    fireEvent.click(await pulsanteReinvio());
    await waitFor(() => {
      expect(screen.queryByTestId('avviso-email-non-confermata')).toBeNull();
    });
  });

  it('troppi reinvii ⇒ messaggio di attesa', async () => {
    rispondi({ me: () => json(me(false)), reinvia: () => errore(429, 'TROPPE_RICHIESTE') });
    await apriPagina('/');
    fireEvent.click(await pulsanteReinvio());
    expect((await screen.findByRole('alert')).textContent).toMatch(/.+/);
  });

  it('nelle pagine di accesso non viene chiesta la sessione', async () => {
    rispondi({ me: () => json(me(false)) });
    await apriPagina('/recupero-password');
    expect(chiamate('/me')).toHaveLength(0);
  });
});
