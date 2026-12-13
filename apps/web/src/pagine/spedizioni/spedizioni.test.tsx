/** Spedizioni e clienti delle spedizioni (F-205). */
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
const RIC = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const LP = 'a2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
      ragioneSociale: 'Laboratorio',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
const contesto = (approvazione: boolean, anagrafica = 'scrittura') => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: {
    ...Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
    ),
    registri: { livello: 'scrittura', approvazione },
    spedizioni: { livello: 'scrittura', approvazione },
    anagrafica: { livello: anagrafica, approvazione: false },
  },
  capacita: [],
  piano: 'pro',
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
const CL = 'b2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const SP = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const cliente = {
  id: CL,
  ragioneSociale: 'Bar Centrale',
  partitaIva: null,
  indirizzo: 'Via Po 1',
  cap: '10100',
  citta: 'Torino',
  provincia: 'TO',
  nazione: null,
  email: 'ordini@bar.example',
  telefono: '011 000000',
  referente: null,
  note: null,
  attivo: true,
  spedizioni: 1,
};
const spedizione = {
  id: SP,
  sedeId: S,
  clienteId: CL,
  cliente: 'Bar Centrale',
  citta: 'Torino',
  speditaIl: '2026-12-13',
  documento: 'DDT 15',
  note: null,
  operatore: 'Ahmed',
  righe: [
    {
      lottoProduzioneId: LP,
      codice: 'SUGO26346-01',
      prodotto: 'Sugo',
      scadenza: '2026-12-17',
      quantita: 2,
      unita: 'kg',
    },
  ],
};

let corpi: { k: string; corpo: unknown }[] = [];
let spedizioni: Record<string, unknown>[] = [];
let clienti: Record<string, unknown>[] = [];

function rispondi(approvazione = true, anagrafica = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(approvazione, anagrafica)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /clienti-spedizioni': () => json({ clienti }),
      'GET /clienti-spedizioni?tutti=true': () => json({ clienti }),
      'POST /clienti-spedizioni': () => {
        const c = { ...cliente, id: L1, ...(corpi.at(-1)?.corpo as object), spedizioni: 0 };
        clienti = [...clienti, c];
        return json(c, 201);
      },
      [`PATCH /clienti-spedizioni/${CL}`]: () => {
        clienti = [{ ...cliente, ...(corpi.at(-1)?.corpo as object) }];
        return json(clienti[0]);
      },
      [`GET /sedi/${S}/spedizioni`]: () => json({ spedizioni }),
      [`GET /sedi/${S}/lotti-produzione/utilizzabili`]: () =>
        json({
          materiePrime: [],
          produzioni: [
            {
              id: LP,
              ricettaId: RIC,
              prodotto: 'Sugo',
              codice: 'SUGO26346-01',
              scadenza: '2026-12-17',
              residuo: 5,
              unita: 'kg',
            },
          ],
        }),
      [`POST /sedi/${S}/spedizioni`]: () => {
        spedizioni = [spedizione];
        return json(spedizione, 201);
      },
      [`DELETE /sedi/${S}/spedizioni/${SP}`]: () => {
        spedizioni = [];
        return new Response(null, { status: 204 });
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  spedizioni = [];
  clienti = [cliente];
});

describe('spedizioni', () => {
  it('nuova spedizione con cliente e lotto, elenco ed eliminazione con approvazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/spedizioni`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Spedizioni' })).toBeDefined();
    expect(await screen.findByText('Nessuna spedizione.')).toBeDefined();
    const modulo = screen.getByRole('form', { name: 'Nuova spedizione' });
    fireEvent.change(await within(modulo).findByLabelText('Cliente'), { target: { value: CL } });
    await within(modulo).findByRole('option', { name: 'Sugo · SUGO26346-01 · residuo 5 kg' });
    fireEvent.change(within(modulo).getByLabelText('Lotto 1'), { target: { value: LP } });
    fireEvent.change(within(modulo).getByLabelText('Quantità spedita (kg)'), {
      target: { value: '2' },
    });
    fireEvent.change(within(modulo).getByLabelText(/Documento di trasporto/), {
      target: { value: 'DDT 15' },
    });
    fireEvent.change(within(modulo).getByLabelText('Data di spedizione'), {
      target: { value: '2026-12-13' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra la spedizione' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /sedi/${S}/spedizioni`,
        corpo: {
          clienteId: CL,
          speditaIl: '2026-12-13',
          documento: 'DDT 15',
          note: '',
          righe: [{ lottoProduzioneId: LP, quantita: 2 }],
        },
      });
    });
    expect(await screen.findByText('Spedizione registrata.')).toBeDefined();
    const riga = await screen.findByTestId('spedizione');
    expect(within(riga).getByText('13/12/2026 · Bar Centrale')).toBeDefined();
    expect(within(riga).getByText('Sugo · lotto SUGO26346-01 · 2 kg')).toBeDefined();
    // Il CSV si apre nel visualizzatore (F-237), nessun collegamento di download diretto.
    expect(screen.getByRole('button', { name: 'Elenco CSV' })).toBeDefined();
    expect(document.querySelector('a[href$=".csv"]')).toBeNull();

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(within(riga).getByRole('button', { name: 'Elimina la spedizione' }));
    await waitFor(() => {
      expect(fetchFinto.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(true);
    });
    expect(await screen.findByText('Nessuna spedizione.')).toBeDefined();

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(esito.violations.map((v) => v.id)).toEqual([]);
  });

  it('errore del server: lotto non spedibile spiegato in italiano', async () => {
    rispondi();
    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      init?.method === 'POST'
        ? Promise.resolve(json({ errore: { codice: 'LOTTO_NON_SPEDIBILE', messaggio: 'x' } }, 422))
        : (base as typeof fetch)(url, init),
    );
    await apriPagina(`/t/${T}/spedizioni`);
    const modulo = await screen.findByRole('form', { name: 'Nuova spedizione' });
    fireEvent.change(await within(modulo).findByLabelText('Cliente'), { target: { value: CL } });
    await within(modulo).findByRole('option', { name: /SUGO26346-01/ });
    fireEvent.change(within(modulo).getByLabelText('Lotto 1'), { target: { value: LP } });
    fireEvent.change(within(modulo).getByLabelText(/Quantità spedita/), { target: { value: '1' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra la spedizione' }));
    expect(await screen.findByText(/bloccato, richiamato, esaurito/)).toBeDefined();
  });

  it('senza approvazione nessuna eliminazione', async () => {
    spedizioni = [spedizione];
    rispondi(false);
    await apriPagina(`/t/${T}/spedizioni`);
    expect(await screen.findByTestId('spedizione')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Elimina la spedizione' })).toBeNull();
  });
});

describe('clienti delle spedizioni', () => {
  it('nuovo cliente, modifica e disattivazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/spedizioni/clienti`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Clienti delle spedizioni' }),
    ).toBeDefined();
    const riga = await screen.findByTestId('cliente-spedizioni');
    expect(within(riga).getByText('Via Po 1, 10100 Torino, TO')).toBeDefined();
    expect(within(riga).getByText('ordini@bar.example · 011 000000')).toBeDefined();
    expect(within(riga).getByText('1 spedizione')).toBeDefined();

    const modulo = screen.getByRole('form', { name: 'Nuovo cliente' });
    fireEvent.change(within(modulo).getByLabelText('Ragione sociale'), {
      target: { value: 'Gastronomia Rossi' },
    });
    fireEvent.change(within(modulo).getByLabelText('Email'), {
      target: { value: 'info@rossi.example' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il cliente' }));
    await waitFor(() => {
      expect(corpi.at(-1)?.k).toBe('POST /clienti-spedizioni');
    });
    expect((corpi.at(-1)?.corpo as { ragioneSociale: string }).ragioneSociale).toBe(
      'Gastronomia Rossi',
    );
    expect(await screen.findByText('Cliente salvato.')).toBeDefined();

    fireEvent.click(within(riga).getByRole('button', { name: 'Disattiva' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PATCH /clienti-spedizioni/${CL}`,
        corpo: { attivo: false },
      });
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(esito.violations.map((v) => v.id)).toEqual([]);
  });

  it('in sola lettura: nessun modulo né pulsanti di modifica', async () => {
    rispondi(false, 'lettura');
    await apriPagina(`/t/${T}/spedizioni/clienti`);
    expect(await screen.findByTestId('cliente-spedizioni')).toBeDefined();
    expect(screen.queryByRole('form', { name: 'Nuovo cliente' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica' })).toBeNull();
  });
});
