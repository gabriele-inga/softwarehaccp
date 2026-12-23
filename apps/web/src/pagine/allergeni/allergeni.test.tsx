/** Matrice degli allergeni (F-303): tabella, filtro, celle accessibili, dati incompleti. */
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
let corpi: unknown[] = [];
const MENU = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const menu = {
  id: MENU,
  nome: 'Vetrina',
  note: null,
  attivo: true,
  versione: 2,
  stampatoIl: '2026-12-10T10:00:00.000Z',
  daRistampare: true,
  piatti: [
    {
      ricettaId: BISCOTTO,
      nome: 'Biscotto',
      sostituzioni: 'Senza glutine su richiesta',
      contiene: ['glutine'],
      tracce: ['latte'],
      completo: true,
      ingredienti: [],
    },
  ],
};
const ricetta = (id: string, nome: string) => ({
  id,
  nome,
  ingredienti: [],
  note: null,
  attiva: true,
  tipo: 'prodotto',
  resaPercentuale: null,
  pesoPorzioneG: null,
  porzioniPerRicetta: null,
});

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    if (init?.body) corpi.push(JSON.parse(String(init.body)));
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /allergeni/matrice': () => json({ righe }),
      'GET /allergeni/matrice?tipo=semilavorato': () =>
        json({ righe: righe.filter((r) => r.tipo === 'semilavorato') }),
      'GET /allergeni/menu': () => json({ menu: [menu] }),
      'GET /ricette': () => json({ ricette: [ricetta(BISCOTTO, 'Biscotto')] }),
      'POST /allergeni/menu': () =>
        json({ ...menu, id: CREMA, nome: 'Carta', versione: 0, stampatoIl: null }, 201),
      'POST /export': () =>
        json(
          {
            id: 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            tipo: 'allergeni_menu',
            sedeId: null,
            stato: 'in_coda',
            richiestoIl: '2026-12-11T10:00:00.000Z',
            completatoIl: null,
            scadeIl: null,
            url: null,
            dal: null,
            al: null,
            versione: null,
            errore: null,
          },
          202,
        ),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  richieste = [];
  corpi = [];
});

describe('matrice degli allergeni (F-303)', () => {
  it('celle con X e T leggibili, incompleti segnati, filtro per tipo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/allergeni`);
    expect(await screen.findByText('Biscotto (dati incompleti)')).toBeDefined();
    expect(screen.getByLabelText('Crema, Latte: contiene').textContent).toBe('X');
    expect(screen.getByLabelText('Crema, Uova: può contenere tracce').textContent).toBe('T');
    expect(screen.getByLabelText('Crema, Sedano: non presente').textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Scarica la matrice in PDF' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Mostra'), { target: { value: 'semilavorato' } });
    await waitFor(() => {
      expect(screen.queryByText('Biscotto (dati incompleti)')).toBeNull();
    });
    expect(richieste).toContain('GET /allergeni/matrice?tipo=semilavorato');
  });
});

describe('menu, cartelli e schede allergeni (F-320)', () => {
  it('versione, da ristampare, PDF del cartello e nuovo menu con sostituzioni', async () => {
    rispondi();
    await apriPagina(`/t/${T}/allergeni`);
    // F-270: i menu sono la seconda vista della pagina.
    fireEvent.click(await screen.findByRole('button', { name: 'Menu e cartelli' }));
    const apri = await screen.findByRole('button', { name: 'Apri il menu Vetrina' });
    // F-409: il titolo della pagina segue la scheda aperta.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Menu e cartelli degli allergeni' }),
    ).toBeDefined();
    expect(screen.getByText('Versione 2 stampata il 10/12/2026')).toBeDefined();
    expect(screen.getByText('Da ristampare')).toBeDefined();
    expect(
      screen.getByText(/sono cambiati dall’ultima stampa di: Vetrina\. Ristampa/),
    ).toBeDefined();
    fireEvent.click(apri);
    const dettaglio = screen.getByRole('dialog', { name: 'Vetrina' });
    expect(within(dettaglio).getByText(/sostituzioni: Senza glutine su richiesta/)).toBeDefined();
    fireEvent.click(within(dettaglio).getByRole('button', { name: 'Chiudi' }));

    fireEvent.click(screen.getByRole('button', { name: 'Cartello allergeni di Vetrina (PDF)' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({
        tipo: 'allergeni_menu',
        menuId: MENU,
        formatoAllergeni: 'cartello',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Nuovo menu' }));
    const form = await screen.findByRole('form', { name: 'Nuovo menu' });
    fireEvent.click(screen.getByRole('button', { name: 'Salva il menu' }));
    expect(await screen.findByText('Inserisci il nome del menu.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nome del menu'), { target: { value: 'Carta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi un piatto' }));
    await screen.findByRole('option', { name: 'Biscotto' });
    fireEvent.change(screen.getByLabelText('Piatto 1'), { target: { value: BISCOTTO } });
    fireEvent.change(screen.getByLabelText('Sostituzioni del piatto 1'), {
      target: { value: ' Pasta di riso ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva il menu' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({
        nome: 'Carta',
        note: null,
        voci: [{ ricettaId: BISCOTTO, sostituzioni: 'Pasta di riso' }],
      });
    });
    await waitFor(() => {
      expect(form.isConnected).toBe(false);
    });
  });
});
