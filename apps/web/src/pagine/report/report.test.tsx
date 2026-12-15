/** Confronto tra sedi (F-099). */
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

const S2 = 'f9000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const v = (indice: number | null, nc: number) => ({
  attesi: indice === null ? 0 : 10,
  inFinestra: indice === null ? 0 : indice / 10,
  indice,
  fuoriLimite: 1,
  ncAperte: nc,
  ncChiuse: 0,
});
const risposta = (confrontoDal: string, confrontoAl: string) => ({
  dal: '2026-09-07',
  al: '2026-10-06',
  confrontoDal,
  confrontoAl,
  sedi: [
    { sedeId: S, nome: 'Via Roma 1', periodo: v(90, 2), confronto: v(70, 1) },
    { sedeId: S2, nome: 'Via Po 2', periodo: v(null, 0), confronto: v(null, 0) },
  ],
  totale: { periodo: v(90, 2), confronto: v(70, 1) },
});
let chiamate: string[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    chiamate.push(k);
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json({ ...contesto, funzioni: ['report_avanzati'] }),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /report/confronto?dal=2026-09-07&al=2026-10-06': () =>
        json(risposta('2026-08-08', '2026-09-06')),
      'GET /report/confronto?dal=2026-09-07&al=2026-10-06&confrontoDal=2025-09-07&confrontoAl=2026-09-06':
        () => json(risposta('2025-09-07', '2026-09-06')),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  chiamate = [];
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-06T10:00:00+02:00'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('confronto tra sedi', () => {
  it('tabella per sede con differenza, CSV e periodo di confronto scelto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/report`);
    const riga = (await screen.findByRole('rowheader', { name: 'Via Roma 1' })).closest('tr');
    expect(riga?.textContent).toContain('90%70%+20 pp');
    expect(
      screen.getByRole('rowheader', { name: 'Via Po 2' }).closest('tr')?.textContent,
    ).toContain('——');
    // F-237: il CSV si apre nel visualizzatore; la richiesta parte solo all'apertura.
    const csv = `/api/v1/t/${T}/report/confronto.csv?dal=2026-09-07&al=2026-10-06`;
    expect(fetchFinto.mock.calls.some(([u]) => String(u) === csv)).toBe(false);
    // Nei test vale il telefono: azioni nel menu «⋯» e periodi dietro «Filtri» (F-270).
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Scarica CSV' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Scegli il periodo di confronto/ }));
    fireEvent.change(screen.getByLabelText('Confronto dal giorno'), {
      target: { value: '2025-09-07' },
    });
    await waitFor(() => {
      expect(chiamate).toContain(
        'GET /report/confronto?dal=2026-09-07&al=2026-10-06&confrontoDal=2025-09-07&confrontoAl=2026-09-06',
      );
    });
    expect(await screen.findByText(/confronto dal 07\/09\/2025 al 06\/09\/2026/)).toBeDefined();
  });

  it('senza la funzione nel piano: avviso', async () => {
    fetchFinto.mockImplementation((url) => {
      const k = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
      if (k === '/me') return Promise.resolve(json(me));
      if (k === '/contesto') return Promise.resolve(json(contesto));
      if (k === '/sedi') return Promise.resolve(json({ sedi: [sede] }));
      return Promise.resolve(json({ notifiche: [], nonLette: 0 }));
    });
    await apriPagina(`/t/${T}/report`);
    expect(
      await screen.findByText('I report avanzati non sono inclusi nel piano dell’azienda.'),
    ).toBeDefined();
  });
});
