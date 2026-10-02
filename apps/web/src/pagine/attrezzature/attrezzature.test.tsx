/** Attrezzature (F-047): elenco, nuova, scheda con punti collegati e QR. */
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
  dueFattori: { richiesta: false, attiva: false },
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

const A1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P2 = 'b2b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const attrezzatura = {
  id: A1,
  sedeId: S,
  localeId: null,
  nome: 'Frigo carni',
  tipo: 'Frigorifero',
  marcaModello: null,
  matricola: 'SN-1',
  attiva: true,
};
const punto = (id: string, nome: string, attrezzaturaId: string | null) => ({
  id,
  sedeId: S,
  localeId: null,
  modelloId: 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  attrezzaturaId,
  nome,
  limiti: {},
  frequenza: null,
  apreNcAuto: false,
  gravitaNcId: null,
  azioniCorrettive: [],
  puntoCriticoCodice: null,
  qrToken: 'a'.repeat(64),
  attivo: true,
  configurato: false,
  valoriEsempio: false,
});
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, config_registri: { livello, approvazione: false } },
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
      [`GET /sedi/${S}/locali`]: () => json({ locali: [] }),
      [`GET /sedi/${S}/attrezzature`]: () => json({ attrezzature: [attrezzatura] }),
      [`POST /sedi/${S}/attrezzature`]: () => json(attrezzatura, 201),
      [`GET /sedi/${S}/attrezzature/${A1}`]: () =>
        json({
          ...attrezzatura,
          punti: [{ id: P1, nome: 'Frigo carni – temperatura', attivo: true }],
          interventi: [],
        }),
      [`PATCH /sedi/${S}/attrezzature/${A1}`]: () => json({ ...attrezzatura, attiva: false }),
      [`GET /sedi/${S}/punti-controllo`]: () =>
        json({
          punti: [punto(P1, 'Frigo carni – temperatura', A1), punto(P2, 'Frigo latticini', null)],
        }),
      [`PATCH /sedi/${S}/punti-controllo/${P2}`]: () => json(punto(P2, 'Frigo latticini', A1)),
      'GET /qr/tok': () =>
        json({ sedeId: S, puntoId: null, attrezzaturaId: A1, nome: 'Frigo carni' }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('attrezzature', () => {
  it('elenco e nuova attrezzatura', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/attrezzature`);
    expect(await screen.findByText('Frigo carni')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Friggitrice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi l’attrezzatura' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/attrezzature`)?.corpo).toEqual({
        nome: 'Friggitrice',
        localeId: null,
        tipo: '',
      });
    });
  });

  it('scheda: punti collegati, collega un punto, disattiva, etichetta QR', async () => {
    rispondi();
    const { router } = await apriPagina('/q/tok');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/attrezzature/${S}/${A1}`);
    });
    expect(await screen.findByRole('link', { name: 'Frigo carni – temperatura' })).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Scarica l’etichetta QR (PDF)' }).getAttribute('href'),
    ).toBe(`/api/v1/t/${T}/sedi/${S}/attrezzature/${A1}/etichetta.pdf`);
    expect(screen.getByText(/Nessun intervento registrato/)).toBeDefined();
    const scelta = await screen.findByLabelText('Collega un punto di controllo');
    await screen.findByRole('option', { name: 'Frigo latticini' });
    fireEvent.change(scelta, { target: { value: P2 } });
    fireEvent.click(screen.getByRole('button', { name: 'Collega' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disattiva' }));
    await waitFor(() => {
      expect(corpi.map((c) => c.corpo)).toEqual([{ attrezzaturaId: A1 }, { attiva: false }]);
    });
    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/attrezzature/${S}/${A1}`);
    await screen.findByRole('link', { name: 'Frigo carni – temperatura' });
    expect(screen.queryByRole('button', { name: 'Disattiva' })).toBeNull();
    expect(screen.queryByLabelText('Collega un punto di controllo')).toBeNull();
  });
});
