/** Impaginazione delle etichette (F-308): ordine con su/giù, carattere, salvataggio, sola lettura. */
import { BLOCCHI_ETICHETTA, FUNZIONALITA } from '@haccp/shared';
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
const contesto = (livello: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: '*',
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      { livello: f === 'config_registri' ? livello : 'scrittura', approvazione: false },
    ]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});

const corpi: unknown[] = [];
function rispondi(livello = 'scrittura') {
  corpi.length = 0;
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (k === 'PUT /etichette/layout' && typeof init?.body === 'string') {
      const corpo = JSON.parse(init.body) as { ordine: string[]; scala: number };
      corpi.push(corpo);
      return Promise.resolve(json({ ...corpo, standard: false }));
    }
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(livello)),
      'GET /sedi': () => json({ sedi: [] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /etichette/layout': () =>
        json({ ordine: [...BLOCCHI_ETICHETTA], scala: 100, standard: true }),
    };
    const f = mappa[k];
    return Promise.resolve(f ? f() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

describe('impaginazione delle etichette (F-308)', () => {
  it('sposta un blocco, ingrandisce il carattere e salva', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/etichette/impaginazione`);
    expect(
      await screen.findByRole('heading', { name: 'Impaginazione delle etichette' }),
    ).toBeDefined();
    expect(screen.getByText('1. Denominazione')).toBeDefined();
    expect(
      (screen.getByRole('button', { name: 'Sposta su Denominazione' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Sposta su Quantità netta' }));
    expect(screen.getByText('5. Quantità netta')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Dimensione del carattere'), {
      target: { value: '150' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva l’impaginazione' }));
    expect(await screen.findByText('Impaginazione salvata.')).toBeDefined();
    const corpo = corpi[0] as { ordine: string[]; scala: number };
    expect(corpo.scala).toBe(150);
    expect(corpo.ordine.indexOf('quantitaNetta')).toBe(4);
    expect(corpo.ordine).toHaveLength(BLOCCHI_ETICHETTA.length);

    fireEvent.click(screen.getByRole('button', { name: 'Ripristina l’ordine standard' }));
    expect(screen.getByText('6. Quantità netta')).toBeDefined();
  });

  it('in sola lettura mostra lo schema senza comandi', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/etichette/impaginazione`);
    expect(await screen.findByText('1. Denominazione')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Salva l’impaginazione' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sposta su/ })).toBeNull();
    expect((screen.getByLabelText('Dimensione del carattere') as HTMLSelectElement).disabled).toBe(
      true,
    );
  });
});
