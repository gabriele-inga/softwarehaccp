/** Calendario attività (F-097). */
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

const PUNTO = 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const ATTR = 'c2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const evento = (o: Record<string, unknown>) => ({
  id: '',
  ora: null,
  puntoId: null,
  attrezzaturaId: null,
  documentoId: null,
  verificaId: null,
  sedeId: S,
  ...o,
});
const eventi = [
  evento({
    tipo: 'controllo',
    id: 'c3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
    giorno: '2026-10-02',
    ora: '08:00',
    titolo: 'Frigo 1',
    stato: 'atteso',
    puntoId: PUNTO,
  }),
  evento({
    tipo: 'manutenzione',
    id: 'c4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
    giorno: '2026-10-03',
    titolo: 'Abbattitore: Pulizia condensatore',
    stato: 'in_scadenza',
    attrezzaturaId: ATTR,
  }),
];
let chiamate: string[] = [];
function rispondi(funzioni: string[] = ['calendario_attivita']) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    chiamate.push(k);
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json({ ...contesto, funzioni }),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/calendario?dal=2026-09-28&al=2026-10-04`]: () =>
        json({ dal: '2026-09-28', al: '2026-10-04', eventi }),
      [`GET /sedi/${S}/calendario?dal=2026-09-28&al=2026-10-04&tipi=manutenzione%2Cdocumento%2Cformazione%2Caudit`]:
        () => json({ dal: '2026-09-28', al: '2026-10-04', eventi: eventi.slice(1) }),
      [`GET /sedi/${S}/calendario?dal=2026-09-28&al=2026-11-01`]: () =>
        json({ dal: '2026-09-28', al: '2026-11-01', eventi }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  chiamate = [];
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-02T10:00:00+02:00'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('calendario attività', () => {
  it('settimana con i link alle azioni, filtro per tipo e vista mese', async () => {
    rispondi();
    await apriPagina(`/t/${T}/calendario`);
    const controllo = await screen.findByRole('link', { name: /08:00 Frigo 1/ });
    expect(controllo.getAttribute('href')).toBe(`/t/${T}/compila/${PUNTO}`);
    expect(
      screen.getByRole('link', { name: /Abbattitore: Pulizia condensatore/ }).getAttribute('href'),
    ).toBe(`/t/${T}/attrezzature/${S}/${ATTR}`);
    expect(screen.getByRole('heading', { name: 'venerdì 2 ottobre' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // F-270: i tipi di attività stanno dietro «Filtri», con quanti sono spenti.
    expect(screen.queryByRole('checkbox', { name: 'Controlli' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Controlli' }));
    expect(screen.getByRole('button', { name: 'Filtri, 1 attivo' })).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /08:00 Frigo 1/ })).toBeNull();
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Controlli' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mese' }));
    const giorno = await screen.findByRole('button', { name: 'sabato 3 ottobre: 1 attività' });
    fireEvent.click(giorno);
    expect(
      await screen.findByRole('link', { name: /Abbattitore: Pulizia condensatore/ }),
    ).toBeDefined();
  });

  it('senza la funzione nel piano: avviso', async () => {
    rispondi([]);
    await apriPagina(`/t/${T}/calendario`);
    expect(
      await screen.findByText('Il calendario delle attività non è incluso nel piano dell’azienda.'),
    ).toBeDefined();
    expect(chiamate.some((c) => c.includes('/calendario'))).toBe(false);
  });
});
