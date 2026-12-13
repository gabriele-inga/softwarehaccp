/** Conservazione dei dati (F-106): durate vuote = senza limite, regola dell'audit, report. */
import { CATEGORIE_CONSERVAZIONE, FUNZIONALITA } from '@haccp/shared';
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
const situazione = {
  calcolatoIl: '2026-12-13',
  voci: CATEGORIE_CONSERVAZIONE.map((categoria) => ({
    categoria,
    mesi: categoria === 'tracciabilita' ? 24 : null,
    aggiornatoIl: null,
    limite: categoria === 'tracciabilita' ? '2024-12-13' : null,
    oltre: categoria === 'tracciabilita' ? 3 : null,
    piuVecchio: categoria === 'tracciabilita' ? '2021-05-02' : null,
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
      'GET /conservazione': () => json(situazione),
      'PUT /conservazione': () => json(situazione),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
});

describe('conservazione dei dati', () => {
  it('mostra il report, controlla durate e audit, salva, accessibile', async () => {
    await apriPagina(`/t/${T}/impostazioni/conservazione`);
    expect(await screen.findByRole('heading', { name: 'Tracciabilità' })).toBeDefined();
    expect(
      screen.getByText(/3 dati oltre il periodo \(precedenti al 13\/12\/2024\)/),
    ).toBeDefined();
    expect(screen.getByText(/non cancella nulla da solo/)).toBeDefined();
    const campo = (nome: string) =>
      screen.getByLabelText(`Durata in mesi: ${nome}`) as HTMLInputElement;
    expect(campo('Tracciabilità').value).toBe('24');
    expect(campo('Registro delle attività').value).toBe('');

    // Durata non valida: nessuna chiamata.
    fireEvent.change(campo('Registrazioni dei controlli'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva le durate' }));
    expect(await screen.findByText(/numero intero di mesi da 1 a 1200/)).toBeDefined();
    // Audit più corto delle altre categorie: bloccato nel browser.
    fireEvent.change(campo('Registrazioni dei controlli'), { target: { value: '' } });
    fireEvent.change(campo('Registro delle attività'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva le durate' }));
    expect(await screen.findByText(/non può avere una durata più corta/)).toBeDefined();
    expect(corpi).toHaveLength(0);

    fireEvent.change(campo('Registro delle attività'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva le durate' }));
    expect(await screen.findByText('Durate salvate.')).toBeDefined();
    const regole = (
      corpi.find((c) => c.k === 'PUT /conservazione')?.corpo as {
        regole: { categoria: string; mesi: number | null }[];
      }
    ).regole;
    expect(regole).toHaveLength(7);
    expect(regole.find((r) => r.categoria === 'tracciabilita')?.mesi).toBe(24);
    expect(regole.find((r) => r.categoria === 'audit')?.mesi).toBeNull();

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});
