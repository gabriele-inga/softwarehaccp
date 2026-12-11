/** Traduzioni dell'etichetta (F-311): lingua, testi italiani di riferimento, salvataggio. */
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
const R = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const FARINA = 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const traduzioni = (lingua: string, nome: string | null) => ({
  lingua,
  testiIt: { nome: 'Biscotti', conservazione: 'In luogo fresco.', istruzioniUso: null },
  ricetta: { nome, conservazione: null, istruzioniUso: null },
  voci: [{ id: FARINA, tipo: 'materia', nomeIt: 'Farina di grano', nome: null }],
});
const corpi: { k: string; corpo: unknown }[] = [];

function rispondi(livello = 'scrittura') {
  corpi.length = 0;
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const m = /traduzioni\?lingua=(\w+)/.exec(k);
    if (m && typeof init?.body === 'string') {
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
      return Promise.resolve(json(traduzioni(m[1] ?? '', 'Butter biscuits')));
    }
    if (m) return Promise.resolve(json(traduzioni(m[1] ?? '', m[1] === 'de' ? 'Kekse' : null)));
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () =>
        json({
          ...contesto,
          permessi: Object.fromEntries(
            FUNZIONALITA.map((f) => [
              f,
              { livello: f === 'config_registri' ? livello : 'scrittura', approvazione: false },
            ]),
          ),
        }),
      'GET /sedi': () => json({ sedi: [] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
    };
    const f = mappa[k];
    return Promise.resolve(f ? f() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

describe('traduzioni dell’etichetta (F-311)', () => {
  it('compila e salva in inglese, poi cambia lingua', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${R}/traduzioni`);
    expect(
      await screen.findByRole('heading', { name: 'Traduzioni dell’etichetta: Biscotti' }),
    ).toBeDefined();
    expect(screen.getByText('In italiano: In luogo fresco.')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Denominazione'), {
      target: { value: 'Butter biscuits' },
    });
    fireEvent.change(screen.getByLabelText('Farina di grano'), {
      target: { value: 'Wheat flour' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva le traduzioni' }));
    expect(await screen.findByText('Traduzioni salvate.')).toBeDefined();
    expect(corpi[0]?.k).toBe(`PUT /ricette/${R}/traduzioni?lingua=en`);
    expect(corpi[0]?.corpo).toEqual({
      ricetta: { nome: 'Butter biscuits', conservazione: null, istruzioniUso: null },
      voci: [{ id: FARINA, tipo: 'materia', nome: 'Wheat flour' }],
    });

    fireEvent.change(screen.getByLabelText('Lingua'), { target: { value: 'de' } });
    await waitFor(() => {
      expect((screen.getByLabelText('Denominazione') as HTMLInputElement).value).toBe('Kekse');
    });
  });

  it('senza permesso di configurazione: sola lettura', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/ricette/${R}/traduzioni`);
    await screen.findByLabelText('Denominazione');
    expect((screen.getByLabelText('Denominazione') as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: 'Salva le traduzioni' })).toBeNull();
  });
});
