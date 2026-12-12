/** Allergeni, nutrienti e costi delle materie prime (F-301): dati mancanti, compilazione. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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
const MP = 'c0c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const vuota = {
  materiaPrimaId: MP,
  nome: 'Farina',
  unita: 'kg',
  attiva: true,
  nutrienti: {},
  riferimentoNutrienti: '100g',
  baseNutrienti: null,
  fonteNutrienti: null,
  allergeni: null,
  tracce: null,
  fonteAllergeni: null,
  costoAcquisto: null,
  costoUnita: null,
  costoAggiornatoIl: null,
  pesoUnitarioG: null,
  densitaGMl: null,
  aggiornatoIl: null,
  mancanze: ['allergeni', 'nutrienti', 'costo'],
  nutrientiMancanti: [
    'energia_kj',
    'energia_kcal',
    'grassi',
    'grassi_saturi',
    'carboidrati',
    'zuccheri',
    'proteine',
    'sale',
  ],
};

let corpi: { k: string; corpo: unknown }[] = [];
let errorePut: object | null = null;

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /materie-prime/schede': () => json({ schede: [vuota] }),
      [`PUT /materie-prime/${MP}/scheda`]: () =>
        errorePut
          ? json(errorePut, 422)
          : json({
              ...vuota,
              allergeni: ['glutine'],
              tracce: ['soia'],
              nutrienti: { sale: 0.01 },
              mancanze: ['nutrienti', 'costo'],
              nutrientiMancanti: vuota.nutrientiMancanti.filter((c) => c !== 'sale'),
            }),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  corpi = [];
  errorePut = null;
});

describe('schede delle materie prime (F-301)', () => {
  it('segnala i dati mancanti e salva allergeni, tracce e nutrienti', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/schede-materie`);
    expect(
      await screen.findByText(
        'Mancano: allergeni non indicati, valori nutrizionali obbligatori, costo d’acquisto',
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Modifica la scheda di Farina' }));
    // Allergeni non indicati finché non si spunta la casella.
    expect(screen.queryByLabelText('Cereali contenenti glutine')).toBeNull();
    fireEvent.click(
      screen.getByLabelText('Ho indicato gli allergeni di questa materia prima (anche se nessuno)'),
    );
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Cereali contenenti glutine'), {
      target: { value: 'contiene' },
    });
    fireEvent.change(screen.getByLabelText('Soia'), { target: { value: 'tracce' } });
    fireEvent.change(screen.getByLabelText('Sale (g)'), { target: { value: '0,01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la scheda' }));
    expect(await screen.findByText(/Scheda salvata\./)).toBeDefined();
    expect(corpi.find((c) => c.k === `PUT /materie-prime/${MP}/scheda`)?.corpo).toEqual({
      allergeni: ['glutine'],
      tracce: ['soia'],
      fonteAllergeni: null,
      nutrienti: { sale: 0.01 },
      riferimentoNutrienti: '100g',
      baseNutrienti: null,
      fonteNutrienti: null,
      costoAcquisto: null,
      costoUnita: null,
      costoAggiornatoIl: null,
      pesoUnitarioG: null,
      densitaGMl: null,
    });
  });

  it('numeri non validi non si inviano; errore del costo senza unità', async () => {
    errorePut = { errore: { codice: 'COSTO_INCOMPLETO', messaggio: 'costo' } };
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/schede-materie`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica la scheda di Farina' }));
    fireEvent.change(screen.getByLabelText('Grassi (g)'), { target: { value: '-3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la scheda' }));
    expect(
      await screen.findByText('Controlla i numeri: devono essere maggiori o uguali a zero.'),
    ).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(screen.getByLabelText('Grassi (g)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Costo (€)'), { target: { value: '1,20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la scheda' }));
    expect(
      await screen.findByText('Indica il costo insieme all’unità (kg, litro o pezzo).'),
    ).toBeDefined();
    await waitFor(() => {
      expect(corpi).toHaveLength(1);
    });
  });
});
