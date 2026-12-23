/** "I miei clienti" del consulente (F-023). */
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

const T2 = '4f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const T3 = '5f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
function rispondi() {
  fetchFinto.mockImplementation((url) => {
    const k = String(url).replace('/api/v1', '');
    const mappa: Record<string, () => Response> = {
      '/me': () =>
        json({
          ...me,
          membership: [
            { ...me.membership[0], ruolo: 'consulente' },
            {
              ...me.membership[0],
              id: '2b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
              tenantId: T2,
              ragioneSociale: 'Bar Centrale',
              ruolo: 'consulente',
            },
          ],
        }),
      // F-431: scadenze di tutti i clienti (la rotta filtra azienda e periodo nel server).
      '/consulente/scadenze': () =>
        json({
          scadenze: [
            {
              tenantId: T,
              ragioneSociale: 'Trattoria',
              tipo: 'manutenzione',
              id: '6f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              sedeId: '7f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              nome: 'Forno — Taratura',
              scadenza: '2021-02-01',
              stato: 'scaduta',
              percorso: `/t/${T}/attrezzature/7f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/8f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
            },
            {
              tenantId: T2,
              ragioneSociale: 'Bar Centrale',
              tipo: 'riesame',
              id: '9f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              sedeId: null,
              nome: 'Piano HACCP',
              scadenza: '2021-03-01',
              stato: 'scaduta',
              percorso: `/t/${T2}/piano/9f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/riesame`,
            },
          ],
        }),
      '/consulente/clienti': () =>
        json({
          clienti: [
            {
              tenantId: T,
              ragioneSociale: 'Trattoria',
              sedi: 1,
              punti: 4,
              puntiDaConfigurare: 2,
              ncAperte: 2,
              ncGravi: 1,
              mancati: 3,
              scadenze: 1,
              scadute: 1,
              valoriEsempio: 2,
              riesami: 0,
              daApprovare: 1,
              attesi: 40,
              ultimaRegistrazione: new Date(Date.now() - 6 * 86_400_000).toISOString(),
              registrazioniFerme: true,
              ncGravePiuVecchia: new Date(Date.now() - 9 * 86_400_000).toISOString(),
              ncPiuVecchia: new Date(Date.now() - 2 * 86_400_000).toISOString(),
              scadutaPiuVecchia: '2021-02-01',
              stato: 'attenzione',
            },
            {
              tenantId: T2,
              ragioneSociale: 'Bar Centrale',
              sedi: 2,
              punti: 0,
              puntiDaConfigurare: 0,
              ncAperte: 0,
              ncGravi: 0,
              mancati: 0,
              scadenze: 0,
              scadute: 0,
              valoriEsempio: 0,
              riesami: 0,
              daApprovare: 0,
              attesi: 0,
              ultimaRegistrazione: null,
              registrazioniFerme: false,
              ncGravePiuVecchia: null,
              ncPiuVecchia: null,
              scadutaPiuVecchia: null,
              stato: 'da_configurare',
            },
            {
              tenantId: T3,
              ragioneSociale: 'Pasticceria',
              sedi: 1,
              punti: 3,
              puntiDaConfigurare: 0,
              ncAperte: 0,
              ncGravi: 0,
              mancati: 0,
              scadenze: 0,
              scadute: 0,
              valoriEsempio: 0,
              riesami: 0,
              daApprovare: 0,
              attesi: 12,
              ultimaRegistrazione: new Date().toISOString(),
              registrazioniFerme: false,
              ncGravePiuVecchia: null,
              ncPiuVecchia: null,
              scadutaPiuVecchia: null,
              stato: 'in_ordine',
            },
          ],
        }),
    };
    const g = mappa[k.split('?')[0] ?? k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

describe('i miei clienti', () => {
  it('elenco con semaforo e ricerca', async () => {
    rispondi();
    await apriPagina('/clienti');
    // F-434: la tabella è la vista «Riepilogo»; si apre su «Da fare».
    fireEvent.click(await screen.findByRole('button', { name: 'Riepilogo' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'I miei clienti (3)' }),
    ).toBeDefined();
    const trattoria = screen.getByRole('link', { name: 'Apri Trattoria' });
    expect(within(trattoria).getByText('2 non conformità aperte (1 grave)')).toBeDefined();
    expect(within(trattoria).getByText('1 versione da approvare')).toBeDefined();
    expect(within(trattoria).getByText('2 punti con valori di ESEMPIO')).toBeDefined();
    expect(within(trattoria).getByText('3 controlli mancati in 7 giorni')).toBeDefined();
    expect(within(trattoria).getByText('1 scadenza')).toBeDefined();
    // F-403 (B-08): «da configurare» si aggiunge ai problemi, non li nasconde.
    expect(within(trattoria).getByText('da configurare')).toBeDefined();
    expect(trattoria.getAttribute('aria-describedby')).toMatch(/^sintesi-/);
    expect(
      within(screen.getByRole('link', { name: 'Apri Bar Centrale' })).getByText('da configurare'),
    ).toBeDefined();
    // F-430: «solo con problemi» toglie chi è in ordine; l'ordinamento per nome dalla A.
    expect(screen.getByRole('link', { name: 'Apri Pasticceria' })).toBeDefined();
    // Sul telefono ordinamento e filtro stanno nel pannellino «Filtri».
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.click(screen.getByLabelText('Solo con problemi'));
    expect(screen.queryByRole('link', { name: 'Apri Pasticceria' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Ordina per'), { target: { value: 'azienda' } });
    expect(
      within(screen.getByRole('list', { name: 'I miei clienti' }))
        .getAllByRole('link')
        .map((l) => l.getAttribute('aria-label')),
    ).toEqual(['Apri Bar Centrale', 'Apri Trattoria']);
    fireEvent.change(screen.getByLabelText('Cerca un cliente'), { target: { value: 'bar' } });
    expect(screen.queryByRole('link', { name: 'Apri Trattoria' })).toBeNull();
    expect(trattoria.getAttribute('href')).toBe(`/t/${T}`);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('F-431: scadenziario di tutti i clienti diviso per mese; un tocco apre l’azienda giusta', async () => {
    rispondi();
    const { router } = await apriPagina('/clienti');
    await screen.findByRole('link', { name: 'Apri Trattoria' });
    fireEvent.click(screen.getByRole('button', { name: 'Scadenziario' }));
    const forno = await screen.findByRole('button', { name: 'Apri Forno — Taratura in Trattoria' });
    expect(within(forno).getByText('Scaduta il 01/02/2021')).toBeDefined();
    expect(screen.getByText('febbraio 2021')).toBeDefined();
    expect(screen.getByText('marzo 2021')).toBeDefined();
    const richiesta = fetchFinto.mock.calls
      .map(([url]) => String(url))
      .find((u) => u.includes('/consulente/scadenze'));
    expect(richiesta).toMatch(/\?a=\d{4}-\d{2}-\d{2}$/);
    fireEvent.click(forno);
    expect(router.state.location.pathname).toBe(
      `/t/${T}/attrezzature/7f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/8f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
    );
  });

  it('F-433: registrazioni ferme in rosso, ultima registrazione e soglia scelta dal consulente', async () => {
    localStorage.removeItem('haccp.consulente.giorni-ferme');
    rispondi();
    await apriPagina('/clienti');
    // F-434: la tabella è la vista «Riepilogo»; si apre su «Da fare».
    fireEvent.click(await screen.findByRole('button', { name: 'Riepilogo' }));
    const trattoria = await screen.findByRole('link', { name: 'Apri Trattoria' });
    expect(within(trattoria).getByText('Registrazioni ferme da 6 giorni')).toBeDefined();
    expect(
      within(screen.getByRole('link', { name: 'Apri Pasticceria' })).getByText(
        /ultima registrazione oggi/,
      ),
    ).toBeDefined();
    const prima = fetchFinto.mock.calls
      .map(([url]) => String(url))
      .find((u) => u.includes('/consulente/clienti'));
    expect(prima).toMatch(/\?giorniFermo=3$/);
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Registrazioni ferme dopo'), { target: { value: '7' } });
    expect(localStorage.getItem('haccp.consulente.giorni-ferme')).toBe('7');
    await waitFor(() => {
      expect(
        fetchFinto.mock.calls.map(([url]) => String(url)).some((u) => u.endsWith('giorniFermo=7')),
      ).toBe(true);
    });
  });

  it('F-434: «Da fare» divide i clienti per gruppo con i motivi in parole', async () => {
    rispondi();
    const { router } = await apriPagina('/clienti');
    const chiama = await screen.findByRole('region', { name: 'Chiama ora (1 cliente)' });
    const trattoria = within(chiama).getByRole('link', { name: 'Apri Trattoria' });
    expect(trattoria).toBeDefined();
    // Al massimo due motivi, i più importanti, con da quanto tempo; gli altri si contano.
    expect(
      within(chiama).getByRole('link', {
        name: '1 non conformità grave aperta da 9 giorni: apri in Trattoria',
      }),
    ).toBeDefined();
    expect(within(chiama).getByText('Registrazioni ferme da 6 giorni')).toBeDefined();
    expect(within(chiama).getByText('e altri 6')).toBeDefined();
    // Bar Centrale non ha punti: «Da configurare», non un allarme.
    const configura = screen.getByRole('region', { name: 'Da configurare (1 cliente)' });
    expect(within(configura).getByText('nessun punto di controllo')).toBeDefined();
    // Pasticceria è in ordine: solo il conteggio, chiuso.
    expect(screen.getByText('In ordine (1 cliente)')).toBeDefined();
    // «Tocca a me»: per Trattoria restano riesami, approvazioni e configurazione.
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.click(screen.getByLabelText('Solo quello che tocca a me'));
    expect(screen.queryByRole('region', { name: /^Chiama ora/ })).toBeNull();
    const settimana = screen.getByRole('region', { name: 'Questa settimana (1 cliente)' });
    expect(within(settimana).getByText('1 versione da approvare')).toBeDefined();
    fireEvent.click(
      within(settimana).getByRole('link', { name: '1 versione da approvare: apri in Trattoria' }),
    );
    expect(router.state.location.pathname).toBe(`/t/${T}/piano`);
  });

  it('F-434: una scadenza superata apre lo scadenziario di quell’azienda', async () => {
    rispondi();
    const base = fetchFinto.getMockImplementation();
    // Pasticceria con una sola scadenza superata (dal 1° febbraio 2021).
    fetchFinto.mockImplementation(async (url, init) => {
      const risposta = await (base ? base(url, init) : Promise.reject(new Error('nessuna')));
      if (!String(url).includes('/consulente/clienti')) return risposta;
      const corpo = (await risposta.json()) as { clienti: Record<string, unknown>[] };
      return json({
        clienti: corpo.clienti.map((c) =>
          c.ragioneSociale === 'Pasticceria'
            ? {
                ...c,
                scadenze: 1,
                scadute: 1,
                scadutaPiuVecchia: '2021-02-01',
                stato: 'attenzione',
              }
            : c,
        ),
      });
    });
    await apriPagina('/clienti');
    const chiama = await screen.findByRole('region', { name: 'Chiama ora (2 clienti)' });
    fireEvent.click(
      within(chiama).getByRole('button', {
        name: /^1 scadenza superata da \d+ giorni: apri in Pasticceria$/,
      }),
    );
    await screen.findByRole('button', { name: 'Apri Forno — Taratura in Trattoria' });
    // Il filtro dell'azienda dello scadenziario (nel pannellino «Filtri» sul telefono).
    fireEvent.click(screen.getByRole('button', { name: /^Filtri/ }));
    const filtri = screen.getByRole('group', { name: 'Filtri' });
    const azienda = within(filtri).getByRole('combobox', { name: 'Azienda' });
    expect((azienda as HTMLSelectElement).value).toBe(T3);
  });

  it('F-435: lo scadenziario si filtra per tipo, anche campionamenti e fornitori', async () => {
    rispondi();
    await apriPagina('/clienti');
    await screen.findByRole('link', { name: 'Apri Trattoria' });
    fireEvent.click(screen.getByRole('button', { name: 'Scadenziario' }));
    await screen.findByRole('button', { name: 'Apri Forno — Taratura in Trattoria' });
    // Sul telefono i filtri stanno nel pannellino «Filtri».
    const apriFiltri = screen.queryByRole('button', { name: /^Filtri/ });
    if (apriFiltri) fireEvent.click(apriFiltri);
    const tipo = screen.getByRole('combobox', { name: 'Tipo' });
    expect(within(tipo).getByRole('option', { name: 'Campionamento (analisi)' })).toBeDefined();
    expect(within(tipo).getByRole('option', { name: 'Rivalutazione del fornitore' })).toBeDefined();
    fireEvent.change(tipo, { target: { value: 'riesame' } });
    expect(screen.queryByRole('button', { name: 'Apri Forno — Taratura in Trattoria' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Apri Piano HACCP in Bar Centrale' })).toBeDefined();
  });
});
