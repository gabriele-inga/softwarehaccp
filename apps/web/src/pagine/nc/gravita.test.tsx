/** Gravità delle NC (F-050): elenco vuoto di partenza, aggiunta, ordine, rimozione, permessi. */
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

const G1 = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let corpi: unknown[] = [];
let gravita: object[] = [];
function rispondi(livelloNc: string) {
  const ctx = {
    ...contesto,
    ruolo: 'admin',
    permessi: { ...contesto.permessi, nc: { livello: livelloNc, approvazione: true } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /gravita-nc': () => json({ gravita }),
      'PUT /gravita-nc': () => {
        const corpo = JSON.parse(String(init?.body)) as {
          gravita: { nome: string; colore: string }[];
        };
        corpi.push(corpo);
        gravita = corpo.gravita.map((g, i) => ({
          id: G1.replace('f1', `f${String(i + 2)}`),
          ordine: i,
          ...g,
        }));
        return json({ gravita });
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  gravita = [];
});

describe('gravità delle NC', () => {
  it('nessun elenco imposto: si aggiungono, si ordinano, si tolgono e si salvano', async () => {
    rispondi('gestione');
    await apriPagina(`/t/${T}/altro`);
    fireEvent.click(await screen.findByRole('link', { name: 'Gravità delle non conformità' }));
    expect(await screen.findByText('Nessuna gravità definita.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi una gravità' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi una gravità' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salva le gravità' }));
    expect(await screen.findAllByText('Campo obbligatorio')).toHaveLength(2);
    // ESEMPIO – da definire dal consulente HACCP: nomi usati solo per provare il meccanismo.
    fireEvent.change(screen.getByLabelText('Nome della gravità 1'), {
      target: { value: 'Minore' },
    });
    fireEvent.change(screen.getByLabelText('Nome della gravità 2'), {
      target: { value: 'Maggiore' },
    });
    const colori = screen.getAllByLabelText('Colore');
    fireEvent.change(colori[1] as HTMLElement, { target: { value: 'rosso' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sposta su Maggiore' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salva le gravità' }));
    expect(await screen.findByText('Gravità salvate.')).toBeDefined();
    expect(corpi[0]).toEqual({
      gravita: [
        { nome: 'Maggiore', colore: 'rosso' },
        { nome: 'Minore', colore: 'giallo' },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Togli Minore' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salva le gravità' }));
    await waitFor(() => {
      expect(corpi).toHaveLength(2);
    });
    expect(corpi[1]).toEqual({
      gravita: [{ id: expect.any(String), nome: 'Maggiore', colore: 'rosso' }],
    });
  });

  it('senza gestione: voce assente in "Altro", pagina in sola lettura', async () => {
    gravita = [{ id: G1, nome: 'Unica', ordine: 0, colore: 'rosso' }];
    rispondi('scrittura');
    await apriPagina(`/t/${T}/altro`);
    await screen.findByRole('link', { name: 'Punti di controllo' });
    expect(screen.queryByRole('link', { name: 'Gravità delle non conformità' })).toBeNull();
    cleanup();
    await apriPagina(`/t/${T}/impostazioni/gravita`);
    expect(
      ((await screen.findByLabelText('Nome della gravità 1')) as HTMLInputElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Salva le gravità' })).toBeNull();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});
