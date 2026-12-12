/** Bozza di etichetta per l'esportazione (F-310): mercato, «Contains», tabella, mancanze. */
import { FUNZIONALITA } from '@haccp/shared';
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
const bozza = (mercato: string) => ({
  mercato,
  denominazione: 'Biscotto',
  contiene:
    mercato === 'usa'
      ? {
          titolo: 'Contains',
          voci: [
            { nome: 'Wheat', specifica: 'cereale' },
            { nome: 'Milk', specifica: null },
          ],
        }
      : null,
  nonPrevisti: mercato === 'usa' ? ['sedano'] : [],
  pannello: {
    titolo: mercato === 'usa' ? 'Nutrition Facts' : 'NUTRITION INFORMATION',
    porzioneG: 30,
    colonne: mercato === 'usa' ? ['porzione'] : ['porzione', '100g'],
    vd: mercato === 'usa',
    righe:
      mercato === 'usa'
        ? [
            { nome: 'Total Fat', rientro: false, valori: ['3 g'], percentuale: '4%', conVd: true },
            { nome: 'Trans Fat', rientro: true, valori: [null], percentuale: null, conVd: false },
          ]
        : [
            {
              nome: 'Energy',
              rientro: false,
              valori: ['450 kJ (108 Cal)', '1500 kJ (360 Cal)'],
              percentuale: null,
              conVd: false,
            },
          ],
  },
  mancanze: [
    { codice: 'traduzione', dettagli: [] },
    ...(mercato === 'usa'
      ? [
          { codice: 'nutrienti_assenti', dettagli: ['Trans Fat'] },
          { codice: 'specificare', dettagli: ['cereale'] },
        ]
      : []),
  ],
  fonti: ['21 CFR 101.9(c), (d)'],
});

function rispondi() {
  fetchFinto.mockImplementation((url) => {
    const k = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
    const m = /etichetta-export\?mercato=(\w+)/.exec(k);
    if (m) return Promise.resolve(json(bozza(m[1] ?? '')));
    const mappa: Record<string, () => Response> = {
      '/me': () => json(me),
      '/contesto': () => json(contesto),
      '/sedi': () => json({ sedi: [] }),
      '/notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
    };
    const f = mappa[k];
    return Promise.resolve(f ? f() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

describe('etichetta per l’esportazione (F-310)', () => {
  it('Stati Uniti: «Contains», specifiche, da completare; poi ANZ con due colonne', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${R}/etichetta-export`);
    expect(
      await screen.findByRole('heading', { name: 'Etichetta per l’esportazione: Biscotto' }),
    ).toBeDefined();
    expect(screen.getByText(/Bozza di lavoro, non un’etichetta pronta/)).toBeDefined();
    expect(screen.getByText('Wheat').tagName).toBe('STRONG');
    expect(screen.getAllByText(/specificare il cereale/)).toHaveLength(2);
    expect(
      screen.getByText(/non previsti nella dichiarazione di questo paese: Sedano/),
    ).toBeDefined();
    const tabella = screen.getByRole('table', { name: 'Nutrition Facts' });
    expect(tabella.textContent).toContain('4%');
    expect(tabella.textContent).toContain('da completare');
    expect(
      screen.getByText(/Nutrienti richiesti che il software non conosce: Trans Fat/),
    ).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.change(screen.getByLabelText('Paese di destinazione'), { target: { value: 'anz' } });
    const anz = await screen.findByRole('table', { name: 'NUTRITION INFORMATION' });
    expect(anz.textContent).toContain('Per 100 g');
    expect(anz.textContent).toContain('1500 kJ (360 Cal)');
    expect(
      screen.getByText('Nessun allergene da dichiarare tra quelli previsti nel paese.'),
    ).toBeDefined();
  });
});
