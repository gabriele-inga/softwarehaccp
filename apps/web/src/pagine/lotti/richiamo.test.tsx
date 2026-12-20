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
    richiami: { livello: 'scrittura', approvazione },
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

// F-244: registro dei richiami.
const R = 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let chiuso = false;
const dettaglioRichiamo = () => ({
  id: R,
  tipo: 'simulazione',
  origineTipo: 'materia',
  origineCodice: 'POM-7',
  motivo: 'Prova annuale',
  lottiBloccati: 0,
  apertoIl: new Date(Date.now() - 65_000).toISOString(),
  apertoDa: 'Ahmed',
  chiusoIl: chiuso ? new Date().toISOString() : null,
  chiusoDa: chiuso ? 'Ahmed' : null,
  esito: chiuso ? 'Cliente rintracciato' : null,
  durataSecondi: chiuso ? 65 : null,
  albero: albero(),
});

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
      [`POST /sedi/${S}/richiami`]: () => json(dettaglioRichiamo(), 201),
      // JSON senza `albero` (undefined): la voce dell'elenco.
      [`GET /sedi/${S}/richiami`]: () =>
        json({ richiami: [{ ...dettaglioRichiamo(), albero: undefined }] }),
      [`GET /sedi/${S}/richiami/${R}`]: () => json(dettaglioRichiamo()),
      [`POST /sedi/${S}/richiami/${R}/chiusura`]: () => {
        chiuso = true;
        return json(dettaglioRichiamo());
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
/** Da 1280 px: la barra con i pulsanti a icona e il registro come tabella. */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
/** F-270: «Apri nel registro» e «Blocca i lotti coinvolti» aprono il pannello laterale. */
async function apriPannello(nome: string) {
  fireEvent.click(await screen.findByRole('button', { name: nome }));
  return screen.findByRole('form', { name: nome });
}

beforeEach(() => {
  corpi = [];
  bloccato = false;
  chiuso = false;
});

describe('tracciabilità fino ai clienti', () => {
  it('ricerca, albero a valle con clienti, simulazione e blocco con approvazione', async () => {
    rispondi();
    const conferma = vi.fn();
    vi.stubGlobal('confirm', conferma);
    const { router } = await apriPagina(`/t/${T}/tracciabilita/clienti`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tracciabilità fino ai clienti' }),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText(/Lotto, materia prima/), { target: { value: 'orto' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    // F-286: un solo lotto trovato si apre subito; la ricerca resta nell'URL (F-270).
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ cerca: 'orto', lotto: L1 });
    });

    // Scheda del lotto: nome, stato scritto e i numeri di riepilogo.
    const testata = await screen.findByTestId('testata-lotto');
    expect(within(testata).getByRole('heading', { name: 'Pomodoro · lotto POM-7' })).toBeDefined();
    expect(within(testata).getByText('In giacenza')).toBeDefined();
    expect(
      Object.fromEntries(
        [...testata.querySelectorAll('dl > div')].map((d) => [
          d.querySelector('dt')?.textContent,
          d.querySelector('dd')?.textContent,
        ]),
      ),
    ).toEqual({
      'lotti coinvolti': '3',
      'cliente raggiunto': '1',
      fornitore: '1',
      'quantità spedita': '4 kg',
    });

    // A valle un albero: il semilavorato, sotto il lotto che lo usa, sotto il cliente che l'ha
    // ricevuto. Ogni lotto porta alla sua tracciabilità.
    const valle = screen.getByRole('region', { name: 'A valle: dove è finito' });
    const base = within(valle).getByRole('link', { name: /^Base pomodoro · lotto BASE-1/ });
    const sugo = within(valle).getByRole('link', { name: /^Sugo · lotto SUGO-1/ });
    const cliente = within(valle).getByRole('link', { name: /^Bar Centrale/ });
    expect(sugo.getAttribute('href')).toBe(`/t/${T}/tracciabilita/clienti?produzione=${LP}`);
    expect(sugo.textContent).toContain('Rilasciato');
    expect(base.closest('li')?.contains(sugo)).toBe(true);
    expect(sugo.closest('li')?.contains(cliente)).toBe(true);
    expect(cliente.textContent).toContain('Spedito il 13/12/2026 · 4 kg · DDT 7 · Torino');
    const monte = screen.getByRole('region', { name: 'A monte: da dove viene' });
    expect(
      within(monte).getByText('È un lotto ricevuto: a monte c’è il fornitore Orto Srl.'),
    ).toBeDefined();
    const clienti = screen.getByRole('region', { name: 'Clienti raggiunti' });
    expect(within(clienti).getByText('Bar Centrale · 1 spedizione · 4 kg')).toBeDefined();
    expect(
      within(clienti).getByRole('link', { name: 'ordini@bar.example' }).getAttribute('href'),
    ).toBe('mailto:ordini@bar.example');
    // Il report con le firme non è a schermo: esce in stampa.
    expect(screen.queryByRole('heading', { name: 'Firme' })).toBeNull();

    // Una colonna sola, per esempio sul telefono.
    fireEvent.click(screen.getByRole('button', { name: 'A valle' }));
    expect(screen.queryByRole('region', { name: 'A monte: da dove viene' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'A monte' }));
    expect(screen.queryByRole('region', { name: 'A valle: dove è finito' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Clienti raggiunti' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tutto' }));

    // Simulazione: report marcato, blocco nascosto, CSV con il parametro.
    fireEvent.click(screen.getByLabelText('Simulazione di richiamo'));
    expect(screen.getByRole('note').textContent).toContain('SIMULAZIONE DI RICHIAMO');
    expect(screen.queryByRole('button', { name: 'Blocca i lotti coinvolti' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apri nel registro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Scarica CSV' })).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Catena delle preparazioni' }).getAttribute('href'),
    ).toBe(`/t/${T}/tracciabilita?lotto=${L1}`);
    // F-286: in stampa c'è il report di sempre, marcato come simulazione e con le firme.
    const stampa = vi.fn(() => {
      const report = document.querySelector<HTMLElement>('[data-stampa]');
      expect(report?.textContent).toContain('SIMULAZIONE DI RICHIAMO');
      expect(report?.textContent).toContain('Lotti coinvolti: 3');
      expect(report?.textContent).toContain('Recapiti: ordini@bar.example · Torino');
      expect(within(report as HTMLElement).getByRole('heading', { name: 'Firme' })).toBeDefined();
      expect(document.body.classList.contains('stampa-sola')).toBe(true);
    });
    vi.stubGlobal('print', stampa);
    fireEvent.click(screen.getByRole('button', { name: 'Stampa' }));
    expect(stampa).toHaveBeenCalledTimes(1);
    fireEvent(window, new Event('afterprint'));
    await waitFor(() => {
      expect(document.querySelector('[data-stampa]')).toBeNull();
    });
    fireEvent.click(screen.getByLabelText('Simulazione di richiamo'));

    const blocco = await apriPannello('Blocca i lotti coinvolti');
    expect(within(blocco).getByText(/non si possono più usare in produzione/)).toBeDefined();
    expect(within(blocco).getByText('Sugo · lotto SUGO-1')).toBeDefined();
    const blocca = within(blocco).getByRole('button', { name: 'Blocca 3 lotti' });
    // Senza motivo e senza conferma non parte nulla.
    fireEvent.click(blocca);
    expect(await within(blocco).findByText('Scrivi il motivo del blocco.')).toBeDefined();
    fireEvent.change(within(blocco).getByLabelText(/Motivo del blocco/), {
      target: { value: 'Allerta fornitore' },
    });
    fireEvent.click(blocca);
    expect(corpi).toEqual([]);
    fireEvent.click(within(blocco).getByLabelText('Confermo il blocco dei lotti'));
    fireEvent.click(blocca);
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
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Sblocca il lotto ricevuto' }));
    const domanda = await screen.findByRole('dialog', { name: 'Sblocca il lotto ricevuto' });
    expect(domanda.textContent).toContain('Sbloccare il lotto POM-7? Tornerà utilizzabile.');
    fireEvent.click(within(domanda).getByRole('button', { name: 'Sblocca il lotto ricevuto' }));
    expect(conferma).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /sedi/${S}/lotti/${L1}/blocco`,
        corpo: { bloccato: false },
      });
    });

    const risultati = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(risultati.violations).toEqual([]);
  });

  it('F-244: apre una simulazione nel registro, cronometro, chiusura con esito', async () => {
    rispondi();
    await apriPagina(`/t/${T}/tracciabilita/clienti?lotto=${L1}`);
    const apri = await apriPannello('Apri nel registro');
    expect(within(apri).getByText(/nessun lotto viene bloccato/)).toBeDefined();
    expect(within(apri).queryByRole('checkbox')).toBeNull();
    fireEvent.change(within(apri).getByLabelText(/^Motivo/), {
      target: { value: 'Prova annuale' },
    });
    fireEvent.click(within(apri).getByRole('button', { name: 'Apri' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /sedi/${S}/richiami`,
        corpo: { tipo: 'simulazione', lottoId: L1, motivo: 'Prova annuale' },
      });
    });
    // Dettaglio: report marcato come simulazione, cronometro che corre, chiusura.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Simulazione di richiamo' }),
    ).toBeDefined();
    expect(screen.getByRole('note').textContent).toContain('SIMULAZIONE DI RICHIAMO');
    expect(screen.getByRole('timer').textContent).toMatch(/Tempo trascorso: 0:01:0\d/);
    expect(screen.getByText('Motivo: Prova annuale')).toBeDefined();
    fireEvent.change(screen.getByLabelText(/^Esito/), {
      target: { value: 'Cliente rintracciato' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi con questo esito' }));
    expect(await screen.findByText('Durata 0:01:05')).toBeDefined();
    expect(screen.getByText('Esito: Cliente rintracciato')).toBeDefined();
    expect(screen.queryByRole('timer')).toBeNull();
    const risultati = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(risultati.violations).toEqual([]);

    // Registro.
    fireEvent.click(
      within(screen.getByRole('main')).getByRole('link', { name: 'Registro dei richiami' }),
    );
    const voce = await screen.findByTestId('voce-richiamo');
    expect(within(voce).getByText(/Simulazione di richiamo · lotto POM-7/)).toBeDefined();
    expect(within(voce).getByText(/Durata 0:01:05/)).toBeDefined();
  });

  it('F-244: ritiro con conferma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/tracciabilita/clienti?lotto=${L1}`);
    const apri = await apriPannello('Apri nel registro');
    fireEvent.change(within(apri).getByLabelText('Tipo'), { target: { value: 'ritiro' } });
    expect(within(apri).getByText(/Blocca subito tutti i lotti coinvolti/)).toBeDefined();
    expect(
      within(apri).getByText(
        'Aprire «Ritiro dal mercato (clienti)»? I lotti coinvolti verranno bloccati.',
      ),
    ).toBeDefined();
    fireEvent.change(within(apri).getByLabelText(/^Motivo/), { target: { value: 'Analisi' } });
    // Nemmeno un doppio clic apre il ritiro: serve la spunta.
    const bottone = within(apri).getByRole('button', { name: 'Apri' });
    fireEvent.click(bottone);
    fireEvent.click(bottone);
    expect(corpi).toEqual([]);
    const conferma = within(apri).getByLabelText('Confermo: blocca i lotti coinvolti');
    expect(conferma.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(conferma);
    // Cambiando tipo la conferma non vale più.
    fireEvent.change(within(apri).getByLabelText('Tipo'), { target: { value: 'richiamo' } });
    expect((conferma as HTMLInputElement).checked).toBe(false);
    fireEvent.change(within(apri).getByLabelText('Tipo'), { target: { value: 'ritiro' } });
    fireEvent.click(conferma);
    fireEvent.click(bottone);
    await waitFor(() => {
      expect(corpi).toEqual([
        {
          k: `POST /sedi/${S}/richiami`,
          corpo: { tipo: 'ritiro', lottoId: L1, motivo: 'Analisi' },
        },
      ]);
    });
  });

  it('F-270: registro in tabella, ricerca e tipo nell’URL, ritorno dal dettaglio', async () => {
    schermoLargo();
    rispondi();
    const { router } = await apriPagina(`/t/${T}/richiami`);
    const tabella = await screen.findByRole('table', { name: 'Registro dei richiami' });
    expect(within(tabella).getByText('Prova annuale')).toBeDefined();
    expect(within(tabella).getByText('Aperto')).toBeDefined();
    // Le spiegazioni stanno nell'aiuto; nel contenuto nessun collegamento che ripete il menu.
    expect(screen.queryByText(/Si apre dalla tracciabilità/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Aiuto: Registro dei richiami' }));
    expect(await screen.findByText(/Si apre dalla tracciabilità/)).toBeDefined();
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'ritiro' } });
    expect(await screen.findByText('Nessuna voce con questi filtri.')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tipo: 'ritiro' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    fireEvent.click(await screen.findByText('Prova annuale'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Simulazione di richiamo' }),
    ).toBeDefined();
    const risultati = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(risultati.violations).toEqual([]);
    const stampa = vi.fn(() => {
      // In stampa c'è solo il report.
      expect(document.querySelectorAll('[data-stampa]')).toHaveLength(1);
      expect(document.body.classList.contains('stampa-sola')).toBe(true);
    });
    vi.stubGlobal('print', stampa);
    fireEvent.click(screen.getByRole('button', { name: 'Stampa' }));
    expect(stampa).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains('stampa-sola')).toBe(false);
  });

  it('senza approvazione nessun blocco', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/tracciabilita/clienti?lotto=${L1}`);
    expect(await screen.findByRole('link', { name: /^Sugo · lotto SUGO-1/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Blocca i lotti coinvolti' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apri nel registro' })).toBeNull();
  });
});
