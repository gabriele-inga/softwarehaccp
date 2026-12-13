/** Tracciabilità fino ai clienti, simulazione di richiamo e blocco dei lotti (F-206). */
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
const LB = 'a3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

const albero = (bloccato = false) => ({
  origine: {
    tipo: 'materia',
    id: L1,
    codice: 'POM-7',
    nome: 'Pomodoro',
    fornitore: 'Orto Srl',
    data: '2026-12-10T08:00:00.000Z',
    scadenza: '2027-01-10',
    stato: bloccato ? 'bloccato' : 'in_giacenza',
  },
  direzione: 'valle',
  monte: [],
  valle: [
    {
      id: LB,
      padreId: L1,
      livello: 1,
      codice: 'BASE-1',
      prodotto: 'Base pomodoro',
      prodottoIl: '2026-12-11',
      scadenza: null,
      quantitaUsata: 30,
      stato: bloccato ? 'bloccato' : 'rilasciato',
    },
    {
      id: LP,
      padreId: LB,
      livello: 2,
      codice: 'SUGO-1',
      prodotto: 'Sugo',
      prodottoIl: '2026-12-12',
      scadenza: '2026-12-20',
      quantitaUsata: 5,
      stato: bloccato ? 'bloccato' : 'rilasciato',
    },
  ],
  preparazioni: [],
  spedizioni: [
    {
      spedizioneId: SP,
      lottoProduzioneId: LP,
      codiceLotto: 'SUGO-1',
      clienteId: CL,
      cliente: 'Bar Centrale',
      citta: 'Torino',
      email: 'ordini@bar.example',
      telefono: null,
      speditaIl: '2026-12-13',
      documento: 'DDT 7',
      quantita: 4,
      unita: 'kg',
    },
  ],
  riepilogo: {
    lotti: [
      {
        tipo: 'materia',
        id: L1,
        codice: 'POM-7',
        nome: 'Pomodoro',
        stato: 'x',
        bloccabile: !bloccato,
      },
      {
        tipo: 'produzione',
        id: LB,
        codice: 'BASE-1',
        nome: 'Base',
        stato: 'x',
        bloccabile: !bloccato,
      },
      {
        tipo: 'produzione',
        id: LP,
        codice: 'SUGO-1',
        nome: 'Sugo',
        stato: 'x',
        bloccabile: !bloccato,
      },
    ],
    clienti: [
      {
        clienteId: CL,
        cliente: 'Bar Centrale',
        citta: 'Torino',
        email: 'ordini@bar.example',
        telefono: null,
        spedizioni: 1,
        quantita: [{ quantita: 4, unita: 'kg' }],
      },
    ],
    fornitori: ['Orto Srl'],
    quantitaSpedita: [{ quantita: 4, unita: 'kg' }],
  },
});

let corpi: { k: string; corpo: unknown }[] = [];
let bloccato = false;

function rispondi(approvazione = true) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(approvazione)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/tracciabilita/cerca?q=orto`]: () =>
        json({
          lottiMateria: [
            {
              id: L1,
              codice: 'POM-7',
              materia: 'Pomodoro',
              fornitore: 'Orto Srl',
              ricevutoIl: '2026-12-10T08:00:00.000Z',
              scadenza: '2027-01-10',
              stato: 'in_giacenza',
            },
          ],
          lottiProduzione: [],
        }),
      [`GET /sedi/${S}/tracciabilita?lottoId=${L1}`]: () => json(albero(bloccato)),
      [`POST /sedi/${S}/tracciabilita/blocco`]: () => {
        bloccato = true;
        return json({ modificati: 3 });
      },
      [`POST /sedi/${S}/lotti/${L1}/blocco`]: () => {
        bloccato = false;
        return new Response(null, { status: 204 });
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  bloccato = false;
});

describe('tracciabilità fino ai clienti', () => {
  it('ricerca, albero a valle con clienti, simulazione e blocco con approvazione', async () => {
    rispondi();
    const conferma = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await apriPagina(`/t/${T}/tracciabilita/clienti`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tracciabilità fino ai clienti' }),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText(/Lotto, materia prima/), { target: { value: 'orto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    fireEvent.click(await screen.findByRole('link', { name: /^Pomodoro · lotto POM-7/ }));

    expect(await screen.findByRole('link', { name: 'Sugo · lotto SUGO-1' })).toBeDefined();
    expect(screen.getByText('Lotti coinvolti: 3')).toBeDefined();
    expect(screen.getByText('Fornitori: Orto Srl')).toBeDefined();
    expect(screen.getByText('Recapiti: ordini@bar.example · Torino')).toBeDefined();
    expect(screen.getByText(/13\/12\/2026 · Bar Centrale · lotto SUGO-1 · 4 kg/)).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Firme' })).toBeDefined();

    // Simulazione: report marcato, blocco nascosto, CSV con il parametro.
    fireEvent.click(screen.getByLabelText('Simulazione di richiamo'));
    expect(screen.getByRole('note').textContent).toContain('SIMULAZIONE DI RICHIAMO');
    expect(screen.queryByRole('heading', { name: 'Blocca i lotti coinvolti' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Simulazione di richiamo'));

    const blocco = screen.getByRole('region', { name: 'Blocca i lotti coinvolti' });
    fireEvent.change(within(blocco).getByLabelText(/Motivo del blocco/), {
      target: { value: 'Allerta fornitore' },
    });
    fireEvent.click(within(blocco).getByRole('button', { name: 'Blocca 3 lotti' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /sedi/${S}/tracciabilita/blocco`,
        corpo: {
          lotti: [{ lottoId: L1 }, { lottoProduzioneId: LB }, { lottoProduzioneId: LP }],
          motivo: 'Allerta fornitore',
        },
      });
    });
    expect(await screen.findByText('Lotti bloccati: 3.')).toBeDefined();
    expect(conferma).toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Sblocca il lotto ricevuto' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /sedi/${S}/lotti/${L1}/blocco`,
        corpo: { bloccato: false },
      });
    });

    const risultati = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(risultati.violations).toEqual([]);
  });

  it('senza approvazione nessun blocco', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/tracciabilita/clienti?lotto=${L1}`);
    expect(await screen.findByRole('link', { name: 'Sugo · lotto SUGO-1' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Blocca i lotti coinvolti' })).toBeNull();
  });
});
