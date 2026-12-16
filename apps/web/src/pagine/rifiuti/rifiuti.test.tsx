/** Gestione rifiuti (F-224): contenitori, modulo, permessi. */
import { FUNZIONALITA } from '@haccp/shared';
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
        livello: f === 'config_registri' ? (configura ? 'gestione' : 'lettura') : 'scrittura',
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

const C1 = 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L1 = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const organico = {
  id: C1,
  nome: 'Bidone organico',
  localeId: L1,
  locale: 'Cucina',
  tipoRifiuto: 'Organico',
  deposito: 'Area esterna',
  chiudibile: true,
  note: null,
  puntoId: P1,
  attivo: true,
  configurato: false,
};

function rispondi(configura: boolean, corpi: { k: string; corpo: unknown }[]) {
  fetchFinto.mockImplementation((url, init) => {
    const metodo = init?.method ?? 'GET';
    const k = `${metodo} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (metodo !== 'GET') corpi.push({ k, corpo: JSON.parse(String(init?.body)) });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me('responsabile_haccp')),
      'GET /contesto': () => json(contesto('responsabile_haccp', configura)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/rifiuti`]: () => json({ contenitori: [organico] }),
      [`GET /sedi/${S}/locali`]: () =>
        json({ locali: [{ id: L1, sedeId: S, nome: 'Cucina', ordine: 0, archiviato: false }] }),
      [`POST /sedi/${S}/rifiuti`]: () => json({ ...organico, id: P1, nome: 'Carta' }, 201),
      [`PATCH /sedi/${S}/rifiuti/${C1}`]: () => json({ ...organico, chiudibile: false }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

describe('gestione rifiuti', () => {
  it('elenco, nuovo contenitore senza frequenza predefinita e modifica', async () => {
    const corpi: { k: string; corpo: unknown }[] = [];
    rispondi(true, corpi);
    await apriPagina(`/t/${T}/impostazioni/rifiuti`);
    expect(await screen.findByText('Bidone organico · Cucina')).toBeDefined();
    expect(screen.getByText('Rifiuto: Organico')).toBeDefined();
    expect(screen.getByText('Deposito: Area esterna')).toBeDefined();
    expect(screen.getByText('Chiudibile')).toBeDefined();
    expect(screen.getByText('Frequenza da impostare')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // F-270: il modulo si apre da «Nuovo contenitore» e si chiude dopo il salvataggio.
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo contenitore' }));
    const nuovo = await screen.findByRole('form', { name: 'Nuovo contenitore' });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Aggiungi il contenitore' }));
    expect(await within(nuovo).findByText('Campo obbligatorio')).toBeDefined();
    fireEvent.change(within(nuovo).getByLabelText('Contenitore (es. bidone organico cucina)'), {
      target: { value: 'Carta' },
    });
    await within(nuovo).findByRole('option', { name: 'Cucina' });
    fireEvent.change(within(nuovo).getByLabelText('Locale'), { target: { value: L1 } });
    fireEvent.change(within(nuovo).getByLabelText('Contenitore chiudibile'), {
      target: { value: 'si' },
    });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Aggiungi il contenitore' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/rifiuti`)?.corpo).toEqual({
        nome: 'Carta',
        localeId: L1,
        tipoRifiuto: '',
        deposito: '',
        chiudibile: true,
        note: '',
      });
    });
    expect(await screen.findByText('Contenitore salvato.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Modifica Bidone organico' }));
    const modulo = await screen.findByRole('form', { name: 'Modifica di Bidone organico' });
    fireEvent.change(within(modulo).getByLabelText('Contenitore chiudibile'), {
      target: { value: 'no' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva le modifiche' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /sedi/${S}/rifiuti/${C1}`)?.corpo).toMatchObject({
        chiudibile: false,
      });
    });
  });

  it('senza gestione si legge soltanto', async () => {
    rispondi(false, []);
    await apriPagina(`/t/${T}/impostazioni/rifiuti`);
    expect(await screen.findByText('Bidone organico · Cucina')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo contenitore' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica Bidone organico' })).toBeNull();
  });
});
