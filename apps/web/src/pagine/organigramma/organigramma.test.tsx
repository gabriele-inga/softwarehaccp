/** Organigramma (F-227): vista generata, ruoli, PDF solo con l'export. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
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

const me = (ruolo: string) => ({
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
      ruolo,
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
});
const contesto = (ruolo: string, configura: boolean) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo,
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      {
        livello: f === 'export' ? (configura ? 'scrittura' : 'nessuno') : 'lettura',
        approvazione: false,
      },
    ]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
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

const persona = (id: string, nome: string, mansione: string | null, ruolo: string | null) => ({
  addettoId: id,
  nome,
  mansione,
  ruolo,
});
const A1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const A2 = 'a2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const A3 = 'a3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const organigramma = {
  data: '2026-12-11',
  responsabileAziendale: { ...persona(A1, 'Anna Rossi', 'Titolare', 'admin'), dal: '2026-01-15' },
  sedi: [
    {
      id: S,
      nome: 'Via Roma 1',
      responsabile: null,
      gruppi: [
        {
          mansione: 'Cuoco',
          addetti: [
            persona(A2, 'Marco Bianchi', 'Cuoco', 'dipendente'),
            persona(A3, 'Luca Verdi', 'Cuoco', null),
          ],
        },
      ],
    },
  ],
  senzaSede: [{ mansione: 'Titolare', addetti: [persona(A1, 'Anna Rossi', 'Titolare', 'admin')] }],
};

function rispondi(esporta: boolean) {
  fetchFinto.mockImplementation((url, init) => {
    const metodo = init?.method ?? 'GET';
    const k = `${metodo} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me('responsabile_haccp')),
      'GET /contesto': () => json(contesto('responsabile_haccp', esporta)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /organigramma': () => json(organigramma),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

describe('organigramma', () => {
  it('responsabili, mansioni e ruoli, con il PDF', async () => {
    rispondi(true);
    await apriPagina(`/t/${T}/organigramma`);
    const azienda = await screen.findByRole('region', { name: 'Responsabile HACCP aziendale' });
    expect(within(azienda).getAllByText('Anna Rossi').length).toBe(2);
    expect(within(azienda).getByText(/in carica dal 15\/01\/2026/)).toBeDefined();
    const sedeVista = screen.getByRole('region', { name: 'Via Roma 1' });
    expect(within(sedeVista).getByText('Non nominato')).toBeDefined();
    expect(within(sedeVista).getByText('Cuoco')).toBeDefined();
    expect(within(sedeVista).getByText(/Dipendente/)).toBeDefined();
    expect(within(sedeVista).getByText(/Senza accesso all’app/)).toBeDefined();
    expect(screen.getByText('Situazione al 11/12/2026')).toBeDefined();
    // F-270: sul telefono le azioni dell'intestazione stanno nel menu «⋯».
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(
      screen.getByRole('button', { name: 'Scarica il PDF (anche per il manuale)' }),
    ).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('senza export niente PDF', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/organigramma`);
    expect(await screen.findByRole('region', { name: 'Via Roma 1' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Altre azioni' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Scarica il PDF/ })).toBeNull();
  });
});
