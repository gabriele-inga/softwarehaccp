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

/** Da 1280 px: la barra con i filtri in linea e l'elenco come tabella. */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
/** F-270: il modulo si apre nel pannello laterale. */
async function apriModulo(pulsante: string) {
  fireEvent.click(await screen.findByRole('button', { name: pulsante }));
  return screen.findByRole('form', { name: pulsante });
}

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
      'POST /clienti-spedizioni/importa': () => {
        const r = corpi.at(-1)?.corpo as { conferma: boolean };
        return json({
          righe: [
            { riga: 2, nome: 'Caffè Perù', stato: 'nuova', errori: [] },
            { riga: 3, nome: 'Bar Centrale', stato: 'esistente', errori: [] },
          ],
          errori: [],
          applicato: r.conferma,
          create: r.conferma ? 1 : 0,
          aggiornate: 0,
          saltate: r.conferma ? 1 : 0,
        });
      },
      [`PATCH /clienti-spedizioni/${CL}`]: () => {
        clienti = [{ ...cliente, ...(corpi.at(-1)?.corpo as object) }];
        return json(clienti[0]);
      },
      [`GET /sedi/${S}/spedizioni`]: () => json({ spedizioni }),
      [`GET /sedi/${S}/spedizioni?cerca=xyz`]: () => json({ spedizioni: [] }),
      [`GET /sedi/${S}/spedizioni?clienteId=${CL}&dal=2026-12-01`]: () => json({ spedizioni }),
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
    expect(screen.queryByRole('form')).toBeNull();
    const modulo = await apriModulo('Nuova spedizione');
    // Ciò che manca si dice nei campi e non parte nulla.
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra la spedizione' }));
    expect(await within(modulo).findByText('Scegli il cliente.')).toBeDefined();
    expect(within(modulo).getByText('Indica la quantità spedita.')).toBeDefined();
    expect(corpi).toEqual([]);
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
    expect(screen.queryByRole('dialog')).toBeNull();
    const riga = await screen.findByTestId('spedizione');
    expect(within(riga).getByText('13/12/2026 · Bar Centrale')).toBeDefined();
    expect(within(riga).getByText('Sugo · lotto SUGO26346-01 · 2 kg')).toBeDefined();
    // Il CSV si apre nel visualizzatore (F-237), nessun collegamento di download diretto. Sul
    // telefono sta nel menu della barra (F-270).
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Scarica CSV' })).toBeDefined();
    expect(document.querySelector('a[href$=".csv"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));

    // Eliminazione dal dettaglio, con la conferma dentro il pannello.
    fireEvent.click(within(riga).getByRole('button', { name: /^Dettagli della spedizione/ }));
    const dettaglio = await screen.findByRole('dialog', { name: 'Spedizione a Bar Centrale' });
    expect(within(dettaglio).getByText('DDT 15')).toBeDefined();
    fireEvent.click(within(dettaglio).getByRole('button', { name: 'Elimina la spedizione' }));
    const domanda = await screen.findByRole('dialog', { name: 'Elimina la spedizione' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(domanda.textContent).toContain('Le quantità tornano nel residuo dei lotti.');
    expect(fetchFinto.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(false);
    fireEvent.click(within(domanda).getByRole('button', { name: 'Elimina la spedizione' }));
    expect(
      await screen.findByText('Spedizione del 13/12/2026 a Bar Centrale eliminata.'),
    ).toBeDefined();
    expect(fetchFinto.mock.calls.some((c) => c[1]?.method === 'DELETE')).toBe(true);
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
    const modulo = await apriModulo('Nuova spedizione');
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
    const riga = await screen.findByTestId('spedizione');
    fireEvent.click(within(riga).getByRole('button', { name: /^Dettagli della spedizione/ }));
    expect(await screen.findByRole('dialog')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Elimina la spedizione' })).toBeNull();
  });

  it('F-270: un lotto senza quantità non sparisce in silenzio dalla spedizione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/spedizioni`);
    const modulo = await apriModulo('Nuova spedizione');
    fireEvent.change(await within(modulo).findByLabelText('Cliente'), { target: { value: CL } });
    await within(modulo).findByRole('option', { name: /SUGO26346-01/ });
    fireEvent.change(within(modulo).getByLabelText('Lotto 1'), { target: { value: LP } });
    fireEvent.change(within(modulo).getByLabelText(/Quantità spedita/), { target: { value: '1' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi un lotto' }));
    fireEvent.change(within(modulo).getByLabelText('Lotto 2'), { target: { value: LP } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra la spedizione' }));
    expect(await within(modulo).findByText('Indica la quantità spedita.')).toBeDefined();
    expect(corpi).toEqual([]);
    // La seconda riga si toglie e la spedizione parte.
    const togli = within(modulo).getAllByRole('button', { name: 'Togli' });
    fireEvent.click(togli[1] as HTMLElement);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra la spedizione' }));
    expect(await screen.findByText('Spedizione registrata.')).toBeDefined();
  });

  it('F-270: tabella su desktop, ricerca e filtri nell’URL, schede sopra il contenuto', async () => {
    schermoLargo();
    spedizioni = [spedizione];
    rispondi();
    const { router } = await apriPagina(`/t/${T}/spedizioni`);
    const tabella = await screen.findByRole('table', { name: 'Spedizioni' });
    expect(
      within(tabella)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Data', 'Cliente', 'Documento', 'Lotti spediti', 'Registrata da']);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(esito.violations.map((v) => v.id)).toEqual([]);
    // Nessun collegamento ai clienti nel contenuto: c'è la scheda sopra.
    expect(within(screen.getByRole('main')).queryByRole('link', { name: /Clienti/ })).toBeNull();
    const cerca = screen.getByLabelText('Cerca cliente, documento, lotto o prodotto');
    fireEvent.change(cerca, { target: { value: 'xyz' } });
    expect(await screen.findByText('Nessuna spedizione con questi filtri.')).toBeDefined();
    fireEvent.change(cerca, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Cliente'), { target: { value: CL } });
    fireEvent.click(screen.getByRole('button', { name: /^Filtri/ }));
    fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-12-01' } });
    expect(await screen.findByRole('button', { name: 'Filtri, 2 attivi' })).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ cliente: CL, dal: '2026-12-01' });
    });
    // Tutta la riga apre il dettaglio.
    fireEvent.click(await screen.findByText('Sugo · lotto SUGO26346-01 · 2 kg'));
    expect(await screen.findByRole('dialog', { name: 'Spedizione a Bar Centrale' })).toBeDefined();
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
    expect(
      within(riga).getByText(
        'Via Po 1, 10100 Torino, TO · ordini@bar.example · 011 000000 · 1 spedizione',
      ),
    ).toBeDefined();

    const modulo = await apriModulo('Nuovo cliente');
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il cliente' }));
    expect(await within(modulo).findByText('Scrivi la ragione sociale.')).toBeDefined();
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
    expect(screen.queryByRole('dialog')).toBeNull();

    // Modifica: la riga apre il modulo con i dati del cliente.
    fireEvent.click(within(riga).getByRole('button', { name: 'Modifica Bar Centrale' }));
    const modifica = await screen.findByRole('form', { name: 'Modifica Bar Centrale' });
    expect((within(modifica).getByLabelText('Città') as HTMLInputElement).value).toBe('Torino');
    fireEvent.change(within(modifica).getByLabelText('Referente'), { target: { value: 'Luca' } });
    fireEvent.click(within(modifica).getByRole('button', { name: 'Salva il cliente' }));
    await waitFor(() => {
      expect(corpi.at(-1)?.k).toBe(`PATCH /clienti-spedizioni/${CL}`);
    });
    expect(corpi.at(-1)?.corpo).toMatchObject({
      ragioneSociale: 'Bar Centrale',
      referente: 'Luca',
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Disattiva Bar Centrale' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PATCH /clienti-spedizioni/${CL}`,
        corpo: { attivo: false },
      });
    });
    expect(await screen.findByText('Bar Centrale disattivato.')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(esito.violations.map((v) => v.id)).toEqual([]);
  });

  it('in sola lettura: nessun modulo né pulsanti di modifica', async () => {
    rispondi(false, 'lettura');
    await apriPagina(`/t/${T}/spedizioni/clienti`);
    expect(await screen.findByTestId('cliente-spedizioni')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo cliente' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Modifica/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Disattiva/ })).toBeNull();
    // F-279: chi legge soltanto esporta ma non importa.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Importa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    // F-270: la riga apre i dati del cliente, senza campi.
    fireEvent.click(screen.getByRole('button', { name: 'Dettagli di Bar Centrale' }));
    const scheda = await screen.findByRole('dialog', { name: 'Bar Centrale' });
    expect(within(scheda).getByText('ordini@bar.example')).toBeDefined();
    expect(within(scheda).queryByRole('textbox')).toBeNull();
  });

  it('F-279: importa i clienti da CSV con anteprima e conferma', async () => {
    schermoLargo();
    rispondi();
    await apriPagina(`/t/${T}/spedizioni/clienti`);
    await screen.findByTestId('cliente-spedizioni');
    // I due pulsanti sono affiancati nella barra strumenti, «Importa» prima di «Esporta».
    const barra = screen.getByRole('group', { name: 'Strumenti dell’elenco' });
    expect(
      within(barra)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label'))
        .filter((n) => n === 'Importa' || n === 'Esporta'),
    ).toEqual(['Importa', 'Esporta']);
    fireEvent.click(within(barra).getByRole('button', { name: 'Importa' }));
    const pannello = await screen.findByRole('dialog', { name: 'Importa i clienti' });
    const controlla = within(pannello).getByRole('button', { name: 'Controlla il file' });
    expect((controlla as HTMLButtonElement).disabled).toBe(true);
    const modello = within(pannello).getByRole('link', { name: 'Scarica il modello vuoto' });
    expect(decodeURIComponent(modello.getAttribute('href') ?? '')).toContain(
      'Ragione sociale;Partita IVA / codice fiscale;',
    );
    // File salvato da Excel in Windows-1252 («Caffè Perù»): si legge lo stesso.
    const byte = new Uint8Array([
      ...new TextEncoder().encode('Ragione sociale\nCaff'),
      0xe8,
      ...new TextEncoder().encode(' Per'),
      0xf9,
      ...new TextEncoder().encode('\nBar Centrale\n'),
    ]);
    fireEvent.change(within(pannello).getByLabelText('File CSV'), {
      target: { files: [new File([byte], 'clienti.csv', { type: 'text/csv' })] },
    });
    await waitFor(() => {
      expect((controlla as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(controlla);
    expect(
      await within(pannello).findByText('Nessun errore: 1 nuove, 0 da aggiornare, 1 da saltare.'),
    ).toBeDefined();
    expect(corpi.at(-1)).toEqual({
      k: 'POST /clienti-spedizioni/importa',
      corpo: {
        csv: 'Ragione sociale\nCaffè Perù\nBar Centrale\n',
        conferma: false,
        sovrascrivi: false,
      },
    });
    expect(within(pannello).getByText(/già presente: sarà saltata/)).toBeDefined();
    // Solo dopo l'anteprima senza errori compare la conferma.
    fireEvent.click(within(pannello).getByRole('button', { name: 'Importa' }));
    expect(
      await screen.findByText('Import completato: 1 nuove, 0 aggiornate, 1 saltate.'),
    ).toBeDefined();
    expect(corpi.at(-1)?.corpo).toMatchObject({ conferma: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
