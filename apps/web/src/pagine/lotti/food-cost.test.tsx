/** Food cost dei prodotti (F-207). */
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
const RIC2 = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const contesto = (anagrafica = 'scrittura') => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: {
    ...Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
    ),
    anagrafica: { livello: anagrafica, approvazione: false },
    food_cost: { livello: anagrafica, approvazione: false },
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
const parametri = {
  manodoperaKg: null,
  energiaKg: null,
  speseGeneraliPerc: null,
  imballoPezzo: null,
  etichettaPezzo: null,
  margineObiettivoPerc: 60,
  ivaPerc: 10,
  prezzoAttuale: 3.3,
};
const prodotti = [
  {
    ricettaId: RIC,
    nome: 'Pasta fresca',
    unitaVendita: 'kg',
    costoMaterieKg: 1.42,
    costoKg: 2.42,
    costoUnita: 2.42,
    foodCostPerc: 47.2,
    margineRealePerc: 19.4,
    prezzoConsigliato: 6.65,
    sottoObiettivo: true,
    incompleto: false,
    mancanze: [],
    parametriMancanti: [],
    parametri,
  },
  {
    ricettaId: RIC2,
    nome: 'Pasta salata',
    unitaVendita: 'pz',
    costoMaterieKg: null,
    costoKg: null,
    costoUnita: null,
    foodCostPerc: null,
    margineRealePerc: null,
    prezzoConsigliato: null,
    sottoObiettivo: false,
    incompleto: true,
    mancanze: ['Sale'],
    parametriMancanti: ['prezzoAttuale'],
    parametri: { ...parametri, margineObiettivoPerc: null, ivaPerc: null, prezzoAttuale: null },
  },
];

/** Testo con gli spazi semplici (quello prima di «€» è indivisibile). */
const piano = (e: HTMLElement) => e.textContent.replace(/\s+/g, ' ');
/** Da 1280 px: la barra con i filtri in linea e l'elenco come tabella (F-270). */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(anagrafica = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(anagrafica)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /food-cost': () => json({ prodotti }),
      [`PUT /food-cost/${RIC}`]: () => json(prodotti[0]),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('food cost', () => {
  it('elenco con margine, prezzo consigliato, filtri e parametri', async () => {
    rispondi();
    await apriPagina(`/t/${T}/food-cost`);
    const voci = await screen.findAllByTestId('food-cost');
    expect(voci).toHaveLength(2);
    const pasta = voci[0];
    if (!pasta) throw new Error('voce');
    for (const testo of ['Costo per kg: 2,42 €', 'Margine 19,4 %', 'Prezzo consigliato 6,65 €'])
      expect(piano(pasta)).toContain(testo);
    expect(within(pasta).getByText('Sotto obiettivo')).toBeDefined();
    const salata = voci[1];
    if (!salata) throw new Error('voce');
    expect(piano(salata)).toContain('Costo non calcolabile');
    expect(within(salata).getByText('Mancano costo o peso di: Sale')).toBeDefined();

    // F-270: sul telefono il filtro sta nel pannellino «Filtri».
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Mostra'), { target: { value: 'incompleti' } });
    expect(screen.getAllByTestId('food-cost')).toHaveLength(1);
    expect(screen.getByText('Pasta salata')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Mostra'), { target: { value: 'sottoObiettivo' } });
    expect(screen.getByText('Pasta fresca')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Mostra'), { target: { value: 'tutti' } });

    const prima = screen.getAllByTestId('food-cost')[0];
    if (!prima) throw new Error('voce');
    fireEvent.click(within(prima).getByRole('button', { name: 'Parametri di Pasta fresca' }));
    const modulo = await screen.findByRole('form', { name: 'Parametri di Pasta fresca' });
    expect((within(modulo).getByLabelText('IVA (%)') as HTMLInputElement).value).toBe('10');
    fireEvent.change(within(modulo).getByLabelText('Manodopera (€/kg)'), {
      target: { value: '1,5' },
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva i parametri' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PUT /food-cost/${RIC}`,
        corpo: { ...parametri, manodoperaKg: 1.5 },
      });
    });
    expect(await screen.findByText('Parametri salvati.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('F-270: tabella con i numeri a destra, ricerca e filtro nell’URL', async () => {
    schermoLargo();
    rispondi();
    const { router } = await apriPagina(`/t/${T}/food-cost`);
    const tabella = await screen.findByRole('table', { name: 'Costo delle ricette' });
    const riga = within(tabella).getByRole('row', { name: /Pasta fresca/ });
    // L'ultima cella ha solo il pulsante dei parametri.
    const celle = within(riga).getAllByRole('cell').slice(0, 5).map(piano);
    expect(celle).toEqual(['1,42 €/kg', '2,42 € / kg', '47,2 %', '19,4 %', '6,65 €']);
    const costo = within(tabella).getByRole('columnheader', { name: 'Costo' });
    expect(costo.className).toContain('text-right');
    fireEvent.change(screen.getByLabelText('Cerca prodotto'), { target: { value: 'salata' } });
    expect(within(tabella).getAllByRole('row')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Mostra'), { target: { value: 'sottoObiettivo' } });
    expect(await screen.findByText('Nessun prodotto in questo elenco.')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ cerca: 'salata', mostra: 'sottoObiettivo' });
    });
    // La spiegazione lunga sta nell'aiuto.
    expect(screen.queryByText(/Costo delle materie prime dalla ricetta/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Aiuto: Costo delle ricette' }));
    expect(await screen.findByText(/Costo delle materie prime dalla ricetta/)).toBeDefined();
  });

  it('con anagrafica in gestione i parametri ci sono', async () => {
    rispondi('gestione');
    await apriPagina(`/t/${T}/food-cost`);
    await screen.findAllByTestId('food-cost');
    expect(screen.getAllByRole('button', { name: /^Parametri di/ })).toHaveLength(2);
  });

  it('in sola lettura niente parametri', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/food-cost`);
    await screen.findAllByTestId('food-cost');
    expect(screen.queryByRole('button', { name: /^Parametri/ })).toBeNull();
  });
});
