/** Lotti di produzione e formato del codice lotto (F-204). */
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
const MP = 'c0c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const contesto = (
  approvazione: boolean,
  configLivello = 'scrittura',
  produzioneLivello = 'scrittura',
) => ({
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
    produzione: { livello: produzioneLivello, approvazione },
    config_registri: { livello: configLivello, approvazione: false },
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
const voce = {
  id: LP,
  sedeId: S,
  ricettaId: RIC,
  prodotto: 'Sugo',
  codiceProdotto: 'SUGO',
  codice: 'SUGO26346-01',
  prodottoIl: '2026-12-12',
  scadenza: '2026-12-17',
  tipoScadenza: 'tmc',
  quantita: 5,
  residuo: 5,
  unita: 'kg',
  confezioni: 10,
  linea: 'Linea 1',
  stato: 'aperto',
  statoEffettivo: 'aperto',
  note: null,
  operatore: 'Ahmed',
  daCompletare: false,
  riusi: 0,
  numeroSpedizioni: 1,
};

let corpi: { k: string; corpo: unknown }[] = [];
let lotti: Record<string, unknown>[] = [];
let formato: Record<string, unknown> | null = null;

const MP_FARINA = 'c9000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let formatoMaterie: Record<string, unknown> | null = null;

function rispondi(
  approvazione = true,
  configLivello = 'scrittura',
  produzioneLivello = 'scrittura',
) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(approvazione, configLivello, produzioneLivello)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /codici-lotto': () =>
        json({
          formato,
          prodotti: [{ ricettaId: RIC, nome: 'Sugo', tipo: 'prodotto', codice: 'SUGO' }],
        }),
      'PUT /codici-lotto/formato': () => {
        formato = {
          ...(corpi.at(-1)?.corpo as object),
          aggiornatoIl: '2026-12-12T10:00:00.000Z',
        };
        return json(formato);
      },
      [`PUT /codici-lotto/prodotti/${RIC}`]: () => new Response(null, { status: 204 }),
      'GET /codici-lotto/materie': () =>
        json({
          formato: formatoMaterie,
          materie: [{ materiaPrimaId: MP_FARINA, nome: 'Farina', codice: null }],
        }),
      'PUT /codici-lotto/materie/formato': () => {
        formatoMaterie = {
          ...(corpi.at(-1)?.corpo as object),
          aggiornatoIl: '2026-12-12T10:00:00.000Z',
        };
        return json(formatoMaterie);
      },
      [`PUT /codici-lotto/materie/${MP_FARINA}`]: () =>
        json({ errore: { codice: 'CODICE_MATERIA_OCCUPATO', messaggio: 'x' } }, 409),
      [`GET /sedi/${S}/lotti-produzione`]: () => json({ lotti }),
      [`GET /sedi/${S}/lotti-produzione?stato=bloccato`]: () =>
        json({ lotti: lotti.filter((l) => l['statoEffettivo'] === 'bloccato') }),
      [`GET /sedi/${S}/lotti-produzione/utilizzabili`]: () =>
        json({
          materiePrime: [
            {
              id: L1,
              materiaPrimaId: MP,
              materia: 'Pomodoro',
              codice: 'POM-1',
              // Lontana nel tempo: i lotti scaduti non si propongono (collaudo M-04).
              scadenza: '2099-12-30',
              residuo: 10,
              unita: 'kg',
            },
            {
              id: 'f9000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              materiaPrimaId: MP,
              materia: 'Pomodoro',
              codice: 'POM-SCADUTO',
              scadenza: '2020-01-01',
              residuo: 3,
              unita: 'kg',
            },
          ],
          produzioni: [],
        }),
      [`GET /ricette/${RIC}`]: () =>
        json({
          id: RIC,
          nome: 'Sugo',
          note: null,
          attiva: true,
          tipo: 'prodotto',
          resaPercentuale: null,
          pesoPorzioneG: null,
          porzioniPerRicetta: null,
          composizione: [
            {
              posizione: 0,
              materiaPrimaId: MP,
              sottoRicettaId: null,
              nome: 'Pomodoro',
              quantita: 1,
              unita: 'kg',
            },
          ],
          usataIn: [],
        }),
      // F-243: fabbisogno con 5,5 kg prodotti (1 kg di pomodoro a dose, resa 100%).
      [`GET /sedi/${S}/lotti-produzione/fabbisogno?ricettaId=${RIC}&quantita=5.5&unita=kg`]: () =>
        json({
          ricettaId: RIC,
          dosi: 5.5,
          dosiCalcolate: true,
          resaIndicata: false,
          righe: [
            {
              posizione: 0,
              materiaPrimaId: MP,
              sottoRicettaId: null,
              nome: 'Pomodoro',
              quantita: 5.5,
              unita: 'kg',
              prelievi: [
                {
                  tipo: 'materia',
                  lottoId: L1,
                  codice: 'POM-1',
                  scadenza: '2026-12-30',
                  quantita: 4,
                  unita: 'kg',
                },
              ],
              mancante: 1.5,
              esclusi: { scaduti: 1, respinti: 0, unitaDiverse: 0 },
            },
          ],
        }),
      [`GET /sedi/${S}/lotti-produzione/fabbisogno?ricettaId=${RIC}&dosi=2`]: () =>
        json({
          ricettaId: RIC,
          dosi: null,
          dosiCalcolate: false,
          resaIndicata: false,
          righe: [
            {
              posizione: 0,
              materiaPrimaId: MP,
              sottoRicettaId: null,
              nome: 'Pomodoro',
              quantita: null,
              unita: 'kg',
              prelievi: [],
              mancante: 0,
              esclusi: { scaduti: 0, respinti: 0, unitaDiverse: 0 },
            },
          ],
        }),
      [`POST /sedi/${S}/lotti-produzione`]: () => {
        lotti = [voce];
        return json({ ...voce, consumi: [], spedizioni: [] }, 201);
      },
      [`GET /sedi/${S}/lotti-produzione/${LP}`]: () =>
        json({
          ...lotti[0],
          consumi: [
            {
              lottoId: L1,
              lottoProduzioneId: null,
              codice: 'POM-1',
              nome: 'Pomodoro',
              fornitore: 'Orto Srl',
              scadenza: '2026-12-30',
              quantita: 4,
              unita: 'kg',
            },
          ],
          // F-205: spedizione del lotto (a valle).
          spedizioni: [
            {
              spedizioneId: 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              clienteId: 'b2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              cliente: 'Bar Centrale',
              citta: 'Torino',
              speditaIl: '2026-12-13',
              documento: 'DDT 15',
              quantita: 1.5,
            },
          ],
        }),
      // F-273: lotti che c'erano il giorno della produzione, e loro aggiunta al lotto.
      [`GET /sedi/${S}/lotti-produzione/utilizzabili?per=${LP}`]: () =>
        json({
          materiePrime: [
            {
              id: L1,
              materiaPrimaId: MP,
              materia: 'Pomodoro',
              codice: 'POM-1',
              scadenza: '2026-12-13',
              residuo: 10,
              unita: 'kg',
            },
          ],
          produzioni: [],
        }),
      [`POST /sedi/${S}/lotti-produzione/${LP}/consumi`]: () => {
        lotti = [{ ...voce, daCompletare: false }];
        return json({ ...lotti[0], consumi: [], spedizioni: [] }, 201);
      },
      [`DELETE /sedi/${S}/lotti-produzione/${LP}`]: () => {
        lotti = [];
        return new Response(null, { status: 204 });
      },
      [`PUT /sedi/${S}/lotti-produzione/${LP}/stato`]: () => {
        const stato = (corpi.at(-1)?.corpo as { stato: string }).stato;
        lotti = [{ ...voce, stato, statoEffettivo: stato }];
        return json({ ...lotti[0], consumi: [], spedizioni: [] });
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  lotti = [];
  formato = null;
  formatoMaterie = null;
});

/** F-270: «Nuovo lotto» apre il modulo nel pannello laterale. */
async function apriModulo() {
  fireEvent.click(await screen.findByRole('button', { name: 'Nuovo lotto' }));
  return screen.findByRole('form', { name: 'Nuovo lotto di produzione' });
}

/** Da 1280 px: la barra con i filtri in linea e l'elenco come tabella. */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe('lotti di produzione', () => {
  it('nuovo lotto dal prodotto con i lotti consumati della composizione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    expect(await screen.findByText('Nessun lotto di produzione.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    await apriModulo();
    expect(await screen.findByText(/Nessun formato impostato: indica il codice/)).toBeDefined();
    fireEvent.change(await screen.findByLabelText('Prodotto'), { target: { value: RIC } });
    // Una riga per l'ingrediente della ricetta, con i suoi lotti.
    const lotto = await screen.findByLabelText('Pomodoro');
    await screen.findByRole('option', { name: 'Pomodoro · POM-1 · residuo 10 kg' });
    // Collaudo M-04: il lotto scaduto non è tra quelli da scegliere.
    expect(screen.queryByRole('option', { name: /POM-SCADUTO/ })).toBeNull();
    fireEvent.change(lotto, { target: { value: `l:${L1}` } });
    fireEvent.change(screen.getByLabelText('Quantità prelevata'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Quantità prodotta'), { target: { value: '5,5' } });
    fireEvent.change(screen.getByLabelText('Codice lotto'), { target: { value: 'SUGO26346-01' } });
    fireEvent.change(screen.getByLabelText('Linea / reparto'), { target: { value: 'Linea 1' } });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Registra il lotto' }));
    expect(await screen.findByText('Lotto registrato: SUGO26346-01.')).toBeDefined();
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/lotti-produzione`)?.corpo).toMatchObject({
      ricettaId: RIC,
      quantita: 5.5,
      unita: 'kg',
      codice: 'SUGO26346-01',
      linea: 'Linea 1',
      stato: 'aperto',
      scadenza: null,
      consumi: [{ lottoId: L1, quantita: 4 }],
    });
    // Salvato: il pannello si chiude e l'elenco mostra il lotto.
    expect(screen.queryByRole('dialog')).toBeNull();
    const riga = await screen.findByTestId('lotto-produzione');
    expect(within(riga).getByText('Aperto')).toBeDefined();
    expect(within(riga).getByText('Prodotto il 12/12/2026 · 5 kg · residuo 5')).toBeDefined();
  });

  it('F-243: fabbisogno dalla ricetta e lotti proposti in ordine di scadenza', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    await apriModulo();
    await screen.findByRole('option', { name: 'Sugo (SUGO)' });
    fireEvent.change(screen.getByLabelText('Prodotto'), { target: { value: RIC } });
    await screen.findByRole('option', { name: 'Pomodoro · POM-1 · residuo 10 kg' });
    fireEvent.change(screen.getByLabelText('Quantità prodotta'), { target: { value: '5,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Calcola e proponi i lotti' }));
    const riepilogo = await screen.findByTestId('fabbisogno');
    expect(screen.getByText('Dosi della ricetta: 5,5')).toBeDefined();
    expect(screen.getByText(/Resa non indicata nella ricetta/)).toBeDefined();
    expect(within(riepilogo).getByText('Pomodoro: 5,5 kg')).toBeDefined();
    expect(within(riepilogo).getByText('mancano 1,5 kg')).toBeDefined();
    expect(within(riepilogo).getByText('1 lotto scaduto escluso')).toBeDefined();
    // La riga di consumo è compilata con il lotto proposto, e resta modificabile.
    expect((screen.getByLabelText('Pomodoro') as HTMLSelectElement).value).toBe(`l:${L1}`);
    const quantita = screen.getByLabelText('Quantità prelevata') as HTMLInputElement;
    expect(quantita.value).toBe('4');
    fireEvent.change(quantita, { target: { value: '3,5' } });
    fireEvent.change(screen.getByLabelText('Codice lotto'), { target: { value: 'SUGO26346-01' } });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Registra il lotto' }));
    expect(await screen.findByText('Lotto registrato: SUGO26346-01.')).toBeDefined();
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/lotti-produzione`)?.corpo).toMatchObject({
      consumi: [{ lottoId: L1, quantita: 3.5 }],
    });
  });

  it('collaudo M-08: quantità senza lotto è un errore; senza lotti consumati serve la conferma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    await apriModulo();
    await screen.findByRole('option', { name: 'Sugo (SUGO)' });
    fireEvent.change(screen.getByLabelText('Prodotto'), { target: { value: RIC } });
    await screen.findByRole('option', { name: 'Pomodoro · POM-1 · residuo 10 kg' });
    fireEvent.change(screen.getByLabelText('Quantità prodotta'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Codice lotto'), { target: { value: 'SUGO-M08' } });
    const prelevata = screen.getByLabelText('Quantità prelevata');
    fireEvent.change(prelevata, { target: { value: '2' } });
    const registra = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Registra il lotto' }));
    };
    registra();
    expect(
      await screen.findByText('Scegli il lotto da cui hai prelevato questa quantità.'),
    ).toBeDefined();
    expect(screen.getByLabelText('Pomodoro').getAttribute('aria-invalid')).toBe('true');
    // Nessun consumo: avviso e casella; senza la casella non parte nulla.
    fireEvent.change(prelevata, { target: { value: '' } });
    registra();
    expect(await screen.findByText(/Puoi registrarlo adesso e aggiungerli dopo/)).toBeDefined();
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/lotti-produzione`)).toBeUndefined();
    fireEvent.click(screen.getByLabelText('Registra adesso e completa dopo'));
    registra();
    expect(await screen.findByText(/^Lotto registrato:/)).toBeDefined();
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/lotti-produzione`)?.corpo).toMatchObject({
      codice: 'SUGO-M08',
      consumi: [],
    });
  });

  it('F-243: dosi non calcolabili, righe invariate', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    await apriModulo();
    await screen.findByRole('option', { name: 'Sugo (SUGO)' });
    fireEvent.change(screen.getByLabelText('Prodotto'), { target: { value: RIC } });
    await screen.findByLabelText('Pomodoro');
    fireEvent.change(screen.getByLabelText('Dosi della ricetta'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Calcola e proponi i lotti' }));
    expect(await screen.findByText(/Le dosi non si calcolano da questa quantità/)).toBeDefined();
    expect((screen.getByLabelText('Pomodoro') as HTMLSelectElement).value).toBe('');
  });

  it('dettaglio con i lotti a monte e cambio di stato solo con l’approvazione', async () => {
    lotti = [voce];
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Dettagli del lotto SUGO26346-01 di Sugo' }),
    );
    expect(await screen.findByText(/Pomodoro · POM-1 · 4 kg/)).toBeDefined();
    // F-205: spedizioni a valle; un lotto spedito non si elimina.
    expect(
      screen.getByText('13/12/2026 · Bar Centrale (Torino) · 1,5 kg · documento DDT 15'),
    ).toBeDefined();
    expect(screen.getByText('Spedito a un cliente: non si può eliminare.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Elimina il lotto' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Cambia stato'), { target: { value: 'bloccato' } });
    fireEvent.click(screen.getByRole('button', { name: 'Applica' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PUT /sedi/${S}/lotti-produzione/${LP}/stato`,
        corpo: { stato: 'bloccato' },
      });
    });
    await waitFor(() => {
      expect(
        document.querySelector('[data-testid="lotto-produzione"] [data-tono]')?.textContent,
      ).toBe('Bloccato');
    });
    // Il dettaglio resta aperto, con il nuovo stato accanto al titolo.
    expect(
      within(screen.getByRole('dialog', { name: 'Lotto SUGO26346-01' })).getAllByText('Bloccato')
        .length,
    ).toBeGreaterThan(0);
  });

  it('F-273: un lotto registrato senza consumi resta «Da completare» e si completa dopo', async () => {
    lotti = [{ ...voce, daCompletare: true }];
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    const dettagli = await screen.findByRole('button', {
      name: 'Dettagli del lotto SUGO26346-01 di Sugo',
    });
    expect(
      [...document.querySelectorAll('[data-testid="lotto-produzione"] [data-tono]')].map(
        (b) => b.textContent,
      ),
    ).toContain('Da completare');
    fireEvent.click(dettagli);
    fireEvent.click(await screen.findByRole('button', { name: 'Aggiungi i lotti consumati' }));
    const pannello = await screen.findByRole('dialog', {
      name: 'Lotti consumati per SUGO26346-01',
    });
    const salva = () => {
      fireEvent.click(within(pannello).getByRole('button', { name: 'Salva i lotti consumati' }));
    };
    // Una riga per ingrediente; il lotto scaduto dopo la produzione si può scegliere.
    const ingrediente = await within(pannello).findByLabelText('Pomodoro');
    salva();
    expect(
      await within(pannello).findByText('Scegli almeno un lotto con la sua quantità.'),
    ).toBeDefined();
    fireEvent.change(ingrediente, { target: { value: `l:${L1}` } });
    fireEvent.change(within(pannello).getByLabelText('Quantità prelevata'), {
      target: { value: '2,5' },
    });
    salva();
    expect(await screen.findByText('Lotti consumati aggiunti a SUGO26346-01.')).toBeDefined();
    expect(corpi.at(-1)).toEqual({
      k: `POST /sedi/${S}/lotti-produzione/${LP}/consumi`,
      corpo: { consumi: [{ lottoId: L1, quantita: 2.5 }] },
    });
    expect(await screen.findByRole('button', { name: 'Aggiungi altri lotti' })).toBeDefined();
  });

  it('F-273: senza il permesso di scrivere non si aggiungono lotti', async () => {
    lotti = [{ ...voce, daCompletare: true }];
    rispondi(false, 'scrittura', 'lettura');
    await apriPagina(`/t/${T}/lotti-produzione`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Dettagli del lotto SUGO26346-01 di Sugo' }),
    );
    expect(await screen.findByText(/Mancano i lotti consumati/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Aggiungi i lotti consumati' })).toBeNull();
  });

  it('senza approvazione: niente cambio di stato né eliminazione', async () => {
    lotti = [voce];
    rispondi(false);
    await apriPagina(`/t/${T}/lotti-produzione`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Dettagli del lotto SUGO26346-01 di Sugo' }),
    );
    expect(await screen.findByText(/Pomodoro · POM-1/)).toBeDefined();
    expect(screen.queryByLabelText('Cambia stato')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Elimina il lotto' })).toBeNull();
  });

  it('F-270: prodotto e quantità mancanti si vedono sui campi; chiudere chiede conferma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti-produzione`);
    const modulo = await apriModulo();
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra il lotto' }));
    expect(await screen.findByText('Indica che prodotto hai fatto.')).toBeDefined();
    expect(screen.getByText('Indica quanto ne hai prodotto.')).toBeDefined();
    // Il focus va al primo campo da correggere.
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Prodotto'));
    });
    expect(corpi).toEqual([]);
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'prova' } });
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    const domanda = screen.getByRole('alertdialog', { name: 'Chiudere senza salvare?' });
    fireEvent.click(within(domanda).getByRole('button', { name: 'Continua a compilare' }));
    expect((screen.getByLabelText('Note') as HTMLInputElement).value).toBe('prova');
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi senza salvare' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Riaperto, il modulo è pulito.
    await apriModulo();
    expect((screen.getByLabelText('Note') as HTMLInputElement).value).toBe('');
  });

  it('F-270: tabella su desktop; la riga apre il dettaglio, filtro e ricerca nell’URL', async () => {
    schermoLargo();
    lotti = [{ ...voce, scadenza: '2020-01-31' }];
    rispondi();
    const { router } = await apriPagina(`/t/${T}/lotti-produzione`);
    const tabella = await screen.findByRole('table', { name: 'Lotti di produzione' });
    expect(
      within(tabella)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['Codice', 'Prodotto', 'Quantità', 'Stato', 'Prodotto il', 'Scadenza']);
    const riga = within(tabella).getByTestId('lotto-produzione');
    expect(within(riga).getByText('TMC superato')).toBeDefined();
    expect(within(riga).getByText('Linea Linea 1')).toBeDefined();
    // CSV e formato dei codici: pulsanti a icona con nome e spiegazione.
    const barra = screen.getByRole('group', { name: 'Strumenti dell’elenco' });
    const csv = within(barra).getByRole('button', { name: 'Scarica CSV' });
    expect(
      document.getElementById(csv.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toMatch(/^Tutti i lotti della sede in un file per Excel/);
    expect(
      within(barra).getByRole('link', { name: 'Formato dei codici lotto' }).getAttribute('href'),
    ).toBe(`/t/${T}/codici-lotto`);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(within(riga).getByText('TMC superato'));
    expect(await screen.findByRole('dialog', { name: 'Lotto SUGO26346-01' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));

    fireEvent.change(within(barra).getByLabelText('Stato'), { target: { value: 'bloccato' } });
    expect(await screen.findByText('Nessun lotto con questi filtri.')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ stato: 'bloccato' });
    });
    fireEvent.click(within(barra).getByRole('button', { name: 'Togli i filtri' }));
    expect(await screen.findByTestId('lotto-produzione')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    expect(document.activeElement).toBe(within(barra).getByRole('searchbox'));
  });

  it('F-270: eliminazione con conferma nel pannello, senza finestre del browser', async () => {
    lotti = [{ ...voce, numeroSpedizioni: 0 }];
    rispondi();
    const conferma = vi.fn();
    vi.stubGlobal('confirm', conferma);
    await apriPagina(`/t/${T}/lotti-produzione`);
    fireEvent.click(await screen.findByRole('button', { name: /^Dettagli del lotto/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Elimina il lotto' }));
    const domanda = await screen.findByRole('alert');
    expect(domanda.textContent).toContain('Eliminare il lotto SUGO26346-01?');
    fireEvent.click(within(domanda).getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Elimina il lotto' }));
    fireEvent.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'Elimina il lotto' }),
    );
    expect(await screen.findByText('Lotto SUGO26346-01 eliminato.')).toBeDefined();
    expect(await screen.findByText('Nessun lotto di produzione.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(conferma).not.toHaveBeenCalled();
  });

  it('F-270: in sola lettura niente «Nuovo lotto»; il formato dei codici solo a chi può', async () => {
    lotti = [voce];
    rispondi(false, 'nessuno', 'lettura');
    await apriPagina(`/t/${T}/lotti-produzione`);
    expect(await screen.findByTestId('lotto-produzione')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo lotto' })).toBeNull();
    // Sul telefono le azioni della barra stanno nel menu.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(await screen.findByRole('button', { name: 'Scarica CSV' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Formato dei codici lotto' })).toBeNull();
  });
});

describe('formato dei codici lotto', () => {
  it('segnaposto, errori, anteprima e salvataggio', async () => {
    rispondi();
    await apriPagina(`/t/${T}/codici-lotto`);
    const modulo = await screen.findByRole('form', { name: 'Lotti di produzione' });
    const campo = within(modulo).getByLabelText('Formato');
    fireEvent.change(campo, { target: { value: '{AA}-' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Inserisci {N}' }));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il formato' }));
    expect(await within(modulo).findByText(/servono il giorno dell’anno/)).toBeDefined();
    fireEvent.click(within(modulo).getByRole('button', { name: 'Inserisci {GGG}' }));
    expect(within(modulo).getByRole('status').textContent).toMatch(/^Anteprima: \d{2}-1\d{3}/);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il formato' }));
    expect(await within(modulo).findByText('Formato salvato.')).toBeDefined();
    expect(corpi.find((c) => c.k === 'PUT /codici-lotto/formato')?.corpo).toEqual({
      formato: '{AA}-{N}{GGG}',
      azzeramento: 'giorno',
      perProdotto: false,
    });
    fireEvent.change(screen.getByLabelText('Codice di Sugo'), { target: { value: 'SUGO2' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Salva' })[0] as HTMLElement);
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PUT /codici-lotto/prodotti/${RIC}`,
        corpo: { codice: 'SUGO2' },
      });
    });
  });

  it('F-240: formato del codice interno dei lotti ricevuti e codici delle materie prime', async () => {
    rispondi();
    await apriPagina(`/t/${T}/codici-lotto`);
    const modulo = await screen.findByRole('form', { name: 'Lotti ricevuti (codice interno)' });
    expect(within(modulo).getByText(/hanno solo il lotto del fornitore/)).toBeDefined();
    expect(within(modulo).getByText('codice della materia prima')).toBeDefined();
    fireEvent.change(within(modulo).getByLabelText('Formato'), {
      target: { value: 'MP{AAAA}{GGG}-{PROD}-{NN}' },
    });
    fireEvent.click(within(modulo).getByLabelText('Progressivo separato per ogni materia prima'));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il formato' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'PUT /codici-lotto/materie/formato')?.corpo).toEqual({
        formato: 'MP{AAAA}{GGG}-{PROD}-{NN}',
        azzeramento: 'giorno',
        perProdotto: true,
      });
    });
    fireEvent.change(screen.getByLabelText('Codice di Farina'), { target: { value: 'FAR' } });
    const riga = screen.getByLabelText('Codice di Farina').closest('li') as HTMLElement;
    fireEvent.click(within(riga).getByRole('button', { name: 'Salva' }));
    expect(
      await within(riga).findByText('Codice già assegnato a un’altra materia prima.'),
    ).toBeDefined();
  });

  it('sola lettura senza configurazione: nessun comando', async () => {
    formato = {
      formato: '{NNN}',
      azzeramento: 'mai',
      perProdotto: false,
      aggiornatoIl: '2026-12-12T10:00:00.000Z',
    };
    rispondi(false, 'lettura');
    await apriPagina(`/t/${T}/codici-lotto`);
    expect(await screen.findByDisplayValue('{NNN}')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Salva il formato' })).toBeNull();
  });
});
