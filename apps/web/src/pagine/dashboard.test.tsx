/** Cruscotto (F-072): riquadri, periodo, collegamenti alle liste filtrate. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../test/apri.js';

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

const dati = (periodo: string, mancati: number) => ({
  periodo,
  dal: '2026-09-30',
  attesi: 8,
  eseguiti: 6,
  mancati,
  inFinestra: 6,
  tardivi: 1,
  indice: 75,
  fuoriLimite: 1,
  ncAperte: [
    {
      gravita: {
        id: 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
        nome: 'Maggiore',
        ordine: 0,
        colore: 'rosso',
      },
      n: 1,
    },
    { gravita: null, n: 2 },
  ],
  inScadenza: 1,
  puntiIncompleti: 2,
});
const serie = (inizi: string[]) =>
  inizi.map((inizio, i) => ({
    inizio,
    attesi: i === 0 ? 0 : 4,
    inFinestra: i === 0 ? 0 : 3,
    indice: i === 0 ? null : 75,
    ncAperte: i,
    ncChiuse: 0,
    fuoriLimite: i * 2,
  }));
let richieste: string[] = [];
const S2 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
function rispondi(dueSedi = false) {
  const ctx = {
    ...contesto,
    ruolo: 'responsabile_haccp',
    permessi: { ...contesto.permessi, dashboard: { livello: 'lettura', approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () =>
        json({ sedi: dueSedi ? [sede, { ...sede, id: S2, nome: 'Via Po 2' }] : [sede] }),
      'GET /dashboard/sedi?periodo=oggi': () =>
        json({
          periodo: 'oggi',
          dal: '2026-10-02',
          sedi: [
            {
              sedeId: S,
              nome: 'Via Roma 1',
              attesi: 8,
              inFinestra: 6,
              indice: 75,
              mancati: 2,
              fuoriLimite: 1,
              ncAperte: 3,
            },
            {
              sedeId: S2,
              nome: 'Via Po 2',
              attesi: 0,
              inFinestra: 0,
              indice: null,
              mancati: 0,
              fuoriLimite: 0,
              ncAperte: 0,
            },
          ],
        }),
      [`GET /sedi/${S2}/dashboard?periodo=oggi`]: () => json(dati('oggi', 0)),
      [`GET /sedi/${S2}/dashboard/andamento?granularita=giorno`]: () =>
        json({ granularita: 'giorno', serie: [] }),
      [`GET /sedi/${S}/dashboard?periodo=oggi`]: () => json(dati('oggi', 0)),
      [`GET /sedi/${S}/dashboard?periodo=7g`]: () => json(dati('7g', 2)),
      [`GET /sedi/${S}/dashboard/andamento?granularita=giorno`]: () =>
        json({ granularita: 'giorno', serie: serie(['2026-09-30', '2026-10-01', '2026-10-02']) }),
      [`GET /sedi/${S}/dashboard/andamento?granularita=mese`]: () =>
        json({ granularita: 'mese', serie: serie(['2026-09-01', '2026-10-01']) }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

describe('cruscotto', () => {
  it('riquadri della sede, cambio periodo, collegamenti e nota sulla conformità', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Cruscotto' })).toBeDefined();
    expect(await screen.findByText('6 su 8')).toBeDefined();
    expect(screen.getAllByText('75 %').length).toBeGreaterThan(0);
    expect(screen.getByText(/Più 1 inserito in ritardo/)).toBeDefined();
    expect(screen.getByText('1 Maggiore · 2 senza gravità')).toBeDefined();
    expect(screen.getByText('2 punti senza limiti o frequenza')).toBeDefined();
    expect(screen.getByText(/non la conformità normativa/)).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Periodo' })).getByRole('button', {
        name: '7 giorni',
      }),
    );
    await waitFor(() => {
      expect(richieste).toContain(`GET /sedi/${S}/dashboard?periodo=7g`);
    });
    expect(
      screen.getByRole('link', { name: 'Apri le registrazioni fuori limite' }).getAttribute('href'),
    ).toBe(`/t/${T}/registri?esito=non_conforme`);
    fireEvent.click(screen.getByRole('link', { name: 'Apri le non conformità' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/nc`);
    });
  });

  it('andamento (F-074): grafici con riassunto accessibile, tabella e cambio di raggruppamento', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const grafico = await screen.findByRole('img', { name: /^Indice di completamento\./ });
    expect(grafico.getAttribute('aria-label')).toBe(
      'Indice di completamento. Ultimo valore: 75 %; massimo nel periodo: 75 %.',
    );
    expect(
      screen.getByRole('img', { name: /^Valori fuori limite\./ }).getAttribute('aria-label'),
    ).toContain('Ultimo valore: 4');
    // Ogni barra ha il suo valore al passaggio del mouse.
    expect(grafico.querySelector('title')?.textContent).toBe('30/09: nessun controllo');
    const tabella = screen.getByRole('table', { name: 'Andamento' });
    const righe = within(tabella).getAllByRole('row');
    expect(righe).toHaveLength(4);
    expect(
      within(righe[3] as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['75 %', '2', '0', '4']);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Raggruppa per' })).getByRole('button', {
        name: 'Mesi',
      }),
    );
    await waitFor(() => {
      expect(
        within(screen.getByRole('table', { name: 'Andamento' })).getAllByRole('row'),
      ).toHaveLength(3);
    });
    expect(screen.getByRole('columnheader', { name: 'Mese' })).toBeDefined();
  });

  it('vista multi-sede (F-075): una riga per sede, il nome apre il cruscotto della sede', async () => {
    rispondi(true);
    await apriPagina(`/t/${T}`);
    const tabella = await screen.findByRole('table', { name: 'Tutte le sedi' });
    const righe = await within(tabella).findAllByRole('row');
    expect(righe).toHaveLength(3);
    expect(
      within(righe[1] as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['75 %', '2', '1', '3']);
    expect(righe[1]?.getAttribute('aria-current')).toBe('true');
    expect(within(righe[2] as HTMLElement).getAllByRole('cell')[0]?.textContent).toBe('—');
    fireEvent.click(screen.getByRole('button', { name: 'Mostra il cruscotto di Via Po 2' }));
    await waitFor(() => {
      expect(richieste).toContain(`GET /sedi/${S2}/dashboard?periodo=oggi`);
    });
  });
});
