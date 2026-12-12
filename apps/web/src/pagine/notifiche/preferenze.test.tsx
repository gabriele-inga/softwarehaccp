/** Preferenze delle notifiche nel profilo e disiscrizione dal digest (F-071). */
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Giulia',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: '2b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      ragioneSociale: 'Trattoria da Esempio',
      statoTenant: 'attivo',
      ruolo: 'dipendente',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
};
const TOKEN = 'a'.repeat(64);
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(disiscrizione = 204) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /me/preferenze-notifiche': () =>
        json({
          digest: { attivo: true, ora: 18 },
          spente: [{ evento: 'nc.aperta', canale: 'email' }],
        }),
      'PUT /me/preferenze-notifiche': () => json(corpi.at(-1)?.corpo),
      'GET /me/accessi': () =>
        json({
          accessi: [
            {
              il: '2026-10-02T08:00:00.000Z',
              azione: 'login',
              ip: '10.0.0.1',
              dispositivo: 'Chrome su Android',
            },
          ],
        }),
      'POST /disiscrizione-digest': () =>
        disiscrizione === 204
          ? new Response(null, { status: 204 })
          : json({ errore: { codice: 'NON_TROVATO', messaggio: 'Collegamento non valido' } }, 404),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('preferenze delle notifiche', () => {
  it('mostra le preferenze e salva ora del digest e canali spenti', async () => {
    rispondi();
    await apriPagina('/profilo');
    const sezione = await screen.findByRole('region', { name: 'Notifiche via email e push' });
    const nc = (await within(sezione).findByText('Non conformità aperta')).closest('li');
    if (!nc) throw new Error('evento mancante');
    expect(within(nc).getByRole('checkbox', { name: 'Email subito' })).toHaveProperty(
      'checked',
      false,
    );
    expect(within(nc).getByRole('checkbox', { name: 'Nel riepilogo' })).toHaveProperty(
      'checked',
      true,
    );
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.change(within(sezione).getByLabelText('Ora del riepilogo'), {
      target: { value: '7' },
    });
    fireEvent.click(within(nc).getByRole('checkbox', { name: 'Email subito' }));
    fireEvent.click(within(nc).getByRole('checkbox', { name: 'Nel riepilogo' }));
    fireEvent.click(within(sezione).getByRole('button', { name: 'Salva le preferenze' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'PUT /me/preferenze-notifiche')?.corpo).toEqual({
        digest: { attivo: true, ora: 7 },
        spente: [{ evento: 'nc.aperta', canale: 'digest' }],
      });
    });
    expect(await screen.findByText('Preferenze salvate.')).toBeDefined();
    // F-124: i miei accessi.
    expect(screen.getByText('02/10/26, 10:00 · Chrome su Android · 10.0.0.1')).toBeDefined();
    // F-080: scaricamento dei dati personali.
    expect(
      screen.getByRole('link', { name: 'Scarica i miei dati personali' }).getAttribute('href'),
    ).toBe('/api/v1/me/dati-personali');
  });

  it('disiscrizione dal link dell’email, anche senza accesso', async () => {
    rispondi();
    await apriPagina(`/disiscrizione-digest?token=${TOKEN}`);
    expect(await screen.findByText(/Non riceverai più il riepilogo giornaliero/)).toBeDefined();
    expect(corpi).toEqual([{ k: 'POST /disiscrizione-digest', corpo: { token: TOKEN } }]);
  });

  it('link non valido o incompleto', async () => {
    rispondi(404);
    await apriPagina(`/disiscrizione-digest?token=${TOKEN}`);
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.queryByText(/Non riceverai più/)).toBeNull();
    cleanup();
    await apriPagina('/disiscrizione-digest?token=corto');
    expect(await screen.findByText(/Il collegamento non è completo/)).toBeDefined();
  });
});
