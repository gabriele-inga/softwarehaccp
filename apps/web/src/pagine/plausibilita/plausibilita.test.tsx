/** F-407: intervalli «valore poco plausibile» dell'azienda: esempi, modifica, ritorno all'esempio. */
import { CHIAVI_PLAUSIBILITA, ESEMPI_PLAUSIBILITA, FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen } from '@testing-library/react';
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
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'admin',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'admin',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'gestione', approvazione: true }]),
  ),
  capacita: ['export_completo'],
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
// ESEMPIO – valore dimostrativo (valori di prova, non limiti HACCP).
const situazione = {
  voci: CHIAVI_PLAUSIBILITA.map((chiave) => ({
    chiave,
    esempio: ESEMPI_PLAUSIBILITA[chiave],
    azienda: chiave === 'temperatura' ? { min: -25, max: 15 } : null,
    aggiornatoIl: null,
  })),
};

let corpi: { k: string; corpo: unknown }[] = [];
beforeEach(() => {
  corpi = [];
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /plausibilita': () => json(situazione),
      'PUT /plausibilita': () => json(situazione),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
});

interface Corpo {
  voci: { chiave: string; min: number | null; max: number | null }[];
}

describe('valori poco plausibili', () => {
  it('mostra esempi e valori dell’azienda, controlla, salva, accessibile', async () => {
    await apriPagina(`/t/${T}/impostazioni/plausibilita`);
    expect(await screen.findByRole('heading', { name: 'Frigoriferi e congelatori' })).toBeDefined();
    expect(screen.getByText('Esempio: da −35 a 30 °C.')).toBeDefined();
    expect(screen.getByText(/da 730 giorni prima a 1825 giorni dopo oggi/)).toBeDefined();
    const campo = (nome: string) => screen.getByLabelText(nome) as HTMLInputElement;
    expect(campo('Minimo in °C: Frigoriferi e congelatori').value).toBe('−25');
    expect(campo('Massimo in °C: Frigoriferi e congelatori').value).toBe('15');
    expect(campo('Minimo in °C: Abbattimento').value).toBe('');

    // Un solo estremo o minimo sopra il massimo: nessuna chiamata.
    fireEvent.change(campo('Minimo in °C: Abbattimento'), { target: { value: '-50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva gli intervalli' }));
    expect(await screen.findByText(/sia il minimo sia il massimo/)).toBeDefined();
    fireEvent.change(campo('Massimo in °C: Abbattimento'), { target: { value: '-60' } });
    expect(await screen.findByText('Il minimo deve essere sotto il massimo.')).toBeDefined();
    expect(corpi).toHaveLength(0);

    // Intervalli validi (virgola decimale, date in giorni prima/dopo); frigo all'esempio.
    fireEvent.change(campo('Massimo in °C: Abbattimento'), { target: { value: '90,5' } });
    fireEvent.change(campo('Giorni prima di oggi: Date'), { target: { value: '365' } });
    fireEvent.change(campo('Giorni dopo oggi: Date'), { target: { value: '1095' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'Torna all’esempio: Frigoriferi e congelatori' }),
    );
    expect(campo('Minimo in °C: Frigoriferi e congelatori').value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Salva gli intervalli' }));
    expect(await screen.findByText('Intervalli salvati.')).toBeDefined();
    const { voci } = corpi.find((c) => c.k === 'PUT /plausibilita')?.corpo as Corpo;
    expect(voci).toHaveLength(9);
    const v = (chiave: string) => voci.find((x) => x.chiave === chiave);
    expect(v('abbattimento')).toEqual({ chiave: 'abbattimento', min: -50, max: 90.5 });
    expect(v('date')).toEqual({ chiave: 'date', min: -365, max: 1095 });
    expect(v('temperatura')).toEqual({ chiave: 'temperatura', min: null, max: null });

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical'),
    ).toEqual([]);
  });
});
