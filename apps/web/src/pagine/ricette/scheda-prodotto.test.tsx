/** Scheda prodotto (F-322): dati calcolati, testi dell'operatore, salvataggio, accessibilità. */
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
    nome: 'Giulia',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Pasticceria',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: '*',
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
  nome: 'Laboratorio',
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
const PANE = 'e7000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const vuoti = {
  origineMaterie: null,
  caratteristiche: null,
  trasformazione: null,
  confezionamento: null,
  distribuzione: null,
  criteri: null,
  usoPrevisto: null,
  consumatori: null,
};
const scheda = {
  ricettaId: PANE,
  nome: 'Pane',
  campi: vuoti,
  ingredienti: [{ nome: 'Farina', via: ['Impasto'] }],
  contiene: ['glutine'],
  tracce: ['soia'],
  completo: true,
  etichetta: {
    tipoData: 'scadenza',
    giorniDurata: 3,
    conservazione: 'Luogo fresco',
    istruzioniUso: null,
  },
  aggiornatoIl: null,
};
let corpi: unknown[] = [];

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body) corpi.push(JSON.parse(String(init.body)));
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /ricette/${PANE}/scheda-prodotto`]: () => json(scheda),
      [`PUT /ricette/${PANE}/scheda-prodotto`]: () =>
        json({
          ...scheda,
          campi: { ...vuoti, usoPrevisto: 'Consumo tal quale' },
          aggiornatoIl: '2026-12-11T10:00:00.000Z',
        }),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  corpi = [];
});

describe('scheda prodotto (F-322)', () => {
  it('mostra i dati calcolati e salva i testi', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/scheda`);
    expect(await screen.findByText(/Farina \(Impasto\)/)).toBeDefined();
    expect(screen.getByText(/Cereali contenenti glutine/)).toBeDefined();
    expect(screen.getByText('3 giorni')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Scarica la scheda in PDF' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Uso previsto'), {
      target: { value: ' Consumo tal quale ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la scheda' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({ ...vuoti, usoPrevisto: 'Consumo tal quale' });
    });
    expect(await screen.findByText('Scheda salvata.')).toBeDefined();
  });
});
