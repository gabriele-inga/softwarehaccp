/** Matrice degli allergeni (F-303): tabella, filtro, celle accessibili, dati incompleti. */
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
const CREMA = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const BISCOTTO = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const righe = [
  {
    ricettaId: BISCOTTO,
    nome: 'Biscotto',
    tipo: 'prodotto',
    contiene: ['glutine'],
    tracce: [],
    completo: false,
  },
  {
    ricettaId: CREMA,
    nome: 'Crema',
    tipo: 'semilavorato',
    contiene: ['latte'],
    tracce: ['uova'],
    completo: true,
  },
];
let richieste: string[] = [];

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /allergeni/matrice': () => json({ righe }),
      'GET /allergeni/matrice?tipo=semilavorato': () =>
        json({ righe: righe.filter((r) => r.tipo === 'semilavorato') }),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  richieste = [];
});

describe('matrice degli allergeni (F-303)', () => {
  it('celle con X e T leggibili, incompleti segnati, filtro per tipo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/allergeni`);
    expect(await screen.findByText('Biscotto (dati incompleti)')).toBeDefined();
    expect(screen.getByLabelText('Crema, Latte: contiene').textContent).toBe('X');
    expect(screen.getByLabelText('Crema, Uova: può contenere tracce').textContent).toBe('T');
    expect(screen.getByLabelText('Crema, Sedano: non presente').textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Scarica la matrice in PDF' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Mostra'), { target: { value: 'semilavorato' } });
    await waitFor(() => {
      expect(screen.queryByText('Biscotto (dati incompleti)')).toBeNull();
    });
    expect(richieste).toContain('GET /allergeni/matrice?tipo=semilavorato');
  });
});
