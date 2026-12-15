/** Statistiche della sede (F-208). */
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
const contesto = (anagrafica = 'lettura') => ({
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
const produzione = {
  tipo: 'produzione',
  colonne: [
    { chiave: 'prodotto', etichetta: 'Prodotto', formato: 'testo' },
    { chiave: 'lotti', etichetta: 'Lotti', formato: 'numero' },
    { chiave: 'quantita', etichetta: 'Quantità prodotta', formato: 'numero' },
    { chiave: 'unita', etichetta: 'Unità', formato: 'testo' },
  ],
  righe: [{ prodotto: 'Sugo', lotti: 2, quantita: 20.5, unita: 'kg' }],
  totali: { prodotto: null, lotti: 2, quantita: null, unita: null },
  valoriIncompleti: false,
};
const consumi = {
  tipo: 'consumi',
  colonne: [
    { chiave: 'materia', etichetta: 'Materia prima', formato: 'testo' },
    { chiave: 'valore', etichetta: 'Valore (€)', formato: 'euro' },
  ],
  righe: [{ materia: 'Pomodoro', valore: 15 }],
  totali: { materia: null, valore: 15 },
  valoriIncompleti: true,
};
const richiami = {
  tipo: 'richiami',
  colonne: [
    { chiave: 'apertoIl', etichetta: 'Aperto il', formato: 'data' },
    { chiave: 'durata', etichetta: 'Durata', formato: 'durata' },
  ],
  righe: [{ apertoIl: '2026-12-01', durata: 3725 }],
  totali: { apertoIl: null, durata: null },
  valoriIncompleti: false,
};

/** Schermo largo: filtri in linea nella barra e azioni come icone (F-270). */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

let richieste: URLSearchParams[] = [];
function rispondi(anagrafica = 'lettura') {
  fetchFinto.mockImplementation((url) => {
    const k = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
    const mappa: Record<string, () => Response> = {
      '/me': () => json(me),
      '/contesto': () => json(contesto(anagrafica)),
      '/sedi': () => json({ sedi: [sede] }),
      '/notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
    };
    const g = mappa[k];
    if (g) return Promise.resolve(g());
    if (k.startsWith(`/sedi/${S}/statistiche?`)) {
      const q = new URLSearchParams(k.split('?')[1]);
      richieste.push(q);
      const dati = { produzione, consumi, richiami }[q.get('tipo') ?? ''] ?? {
        ...produzione,
        righe: [],
        totali: null,
      };
      return Promise.resolve(json({ ...dati, dal: q.get('dal'), al: q.get('al') }));
    }
    return Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

describe('statistiche', () => {
  it('tabella con totali, tipi, periodi rapidi e date', async () => {
    schermoLargo();
    rispondi();
    await apriPagina(`/t/${T}/statistiche`);
    const tabella = await screen.findByRole('table');
    expect(within(tabella).getByRole('columnheader', { name: 'Prodotto' })).toBeDefined();
    expect(within(tabella).getByText('Sugo')).toBeDefined();
    expect(within(tabella).getByText('20,5')).toBeDefined();
    expect(within(tabella).getByText('Totale')).toBeDefined();
    expect(richieste.at(-1)?.get('tipo')).toBe('produzione');
    expect(
      screen.getByRole('button', { name: 'Ultimi 30 giorni' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Scarica CSV' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Stampa' })).toBeDefined();

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Consumi con valore in euro e avviso dei valori parziali.
    fireEvent.change(screen.getByLabelText('Statistica'), { target: { value: 'consumi' } });
    expect(await screen.findByText('Pomodoro')).toBeDefined();
    expect(screen.getAllByText(/15,00\s€/)).toHaveLength(2);
    expect(screen.getByRole('note').textContent).toContain('parziali');

    // Richiami: date e durata leggibili.
    fireEvent.change(screen.getByLabelText('Statistica'), { target: { value: 'richiami' } });
    expect(await screen.findByText('01/12/2026')).toBeDefined();
    expect(screen.getByText('1:02:05')).toBeDefined();

    // Periodo rapido e date a mano; periodo rovesciato non valido.
    fireEvent.click(screen.getByRole('button', { name: 'Oggi' }));
    await waitFor(() => {
      expect(richieste.at(-1)?.get('dal')).toBe(richieste.at(-1)?.get('al'));
    });
    fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-11-30' } });
    await waitFor(() => {
      expect(richieste.at(-1)?.toString()).toBe('tipo=richiami&dal=2026-11-01&al=2026-11-30');
    });
    expect(screen.getByRole('button', { name: 'Oggi' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.change(screen.getByLabelText('Al'), { target: { value: '2026-10-01' } });
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Scarica CSV' })).toBeNull();
    // Togliere le date scelte a mano riporta al periodo di apertura.
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    expect(
      screen.getByRole('button', { name: 'Ultimi 30 giorni' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('F-270: sul telefono la statistica resta in vista, date nei filtri, azioni nel menu', async () => {
    rispondi();
    await apriPagina(`/t/${T}/statistiche`);
    await screen.findByRole('table');
    expect(screen.getByLabelText('Statistica')).toBeDefined();
    expect(screen.queryByLabelText('Dal')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-11-01' } });
    expect(screen.getByRole('button', { name: 'Filtri, 1 attivo' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    const stampa = vi.fn();
    vi.stubGlobal('print', stampa);
    fireEvent.click(screen.getByRole('button', { name: 'Stampa' }));
    expect(stampa).toHaveBeenCalledTimes(1);
  });

  it('senza anagrafica niente costi dei lotti', async () => {
    rispondi('nessuno');
    await apriPagina(`/t/${T}/statistiche`);
    await screen.findByRole('table');
    const tipi = within(screen.getByLabelText('Statistica'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(tipi).not.toContain('Costi dei lotti prodotti');
    expect(tipi).toContain('Fornitori');
  });
});
