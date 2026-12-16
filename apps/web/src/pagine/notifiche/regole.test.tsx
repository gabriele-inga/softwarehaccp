/** Regole di notifica (F-067): predefinite d’esempio, modifica e ritorno al predefinito. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Ahmed',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'dipendente',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'dipendente',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
};
const sede = {
  id: S,
  nome: 'Via Roma 1',
  indirizzo: null,
  comune: null,
  provincia: null,
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  archiviata: false,
};

const R = 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let corpi: { k: string; corpo: unknown }[] = [];
let regole: Record<string, unknown>[] = [];
function rispondi() {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, notifiche: { livello: 'gestione', approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /regole-notifica': () => json({ regole }),
      'PUT /regole-notifica': () => {
        const r = { ...(corpi.at(-1)?.corpo as Record<string, unknown>), id: R };
        regole = [r];
        return json(r);
      },
      [`DELETE /regole-notifica/${R}`]: () => {
        regole = [];
        return new Response(null, { status: 204 });
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  regole = [];
});

describe('regole di notifica', () => {
  it('mostra i predefiniti, salva una regola con anticipo e torna al predefinito', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/notifiche`);
    expect(await screen.findByText('Manutenzione in scadenza o scaduta')).toBeDefined();
    expect(screen.getAllByText(/Predefinita \(esempio\)/).length).toBe(21); // F-100, F-146, F-220, F-221, F-228, F-222, F-209, F-232, F-233 (2)
    expect(screen.getByText(/spenta: serve una regola con l’anticipo/)).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Modifica la regola: Manutenzione in scadenza o scaduta',
      }),
    );
    // F-270: la regola si modifica nel pannello.
    await screen.findByRole('dialog', {
      name: 'Modifica la regola: Manutenzione in scadenza o scaduta',
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Amministratore' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' }));
    fireEvent.change(screen.getByLabelText('Anticipo in giorni (facoltativo)'), {
      target: { value: '7' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la regola' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'PUT /regole-notifica')?.corpo).toEqual({
        sedeId: null,
        evento: 'manutenzione.scaduta',
        ruoli: ['responsabile_haccp'],
        utenti: [],
        canali: ['in_app', 'email'],
        anticipoMinuti: 7 * 1440,
        attiva: true,
      });
    });
    expect(await screen.findByText(/7 giorni di anticipo/)).toBeDefined();

    expect(screen.getByText('Regola salvata: Manutenzione in scadenza o scaduta.')).toBeDefined();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Torna al predefinito: Manutenzione in scadenza o scaduta',
      }),
    );
    await waitFor(() => {
      expect(screen.getAllByText(/Predefinita \(esempio\)/).length).toBe(21); // F-100, F-146, F-220, F-221, F-228, F-222, F-209, F-232, F-233 (2)
    });
  });

  it('controllo in scadenza: anticipo in minuti', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/notifiche`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Modifica la regola: Controllo in scadenza' }),
    );
    fireEvent.change(screen.getByLabelText('Anticipo in minuti'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la regola' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'PUT /regole-notifica')?.corpo).toMatchObject({
        evento: 'controllo.in_scadenza',
        ruoli: ['dipendente'],
        anticipoMinuti: 30,
      });
    });
    expect(await screen.findByText(/30 minuti di anticipo/)).toBeDefined();
  });
});
