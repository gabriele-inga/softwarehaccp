/** Centro notifiche (F-066): campanella con contatore, elenco, letta con link profondo. */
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

const N1 = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const N2 = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const notifica = (id: string, titolo: string, link: string, letta = false) => ({
  id,
  evento: 'nc.aperta',
  titolo,
  corpo: 'Frigo carni: valore fuori limite',
  link,
  sedeId: S,
  letta,
  creataIl: '2026-09-30T08:00:00.000Z',
});
let lette: string[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const non = [
      notifica(N1, 'Nuova non conformità NC-2026-0001', `/t/${T}/nc/${NC}`),
      notifica(N2, 'Fuori limite: Frigo carni', `/t/${T}/registri`),
    ].filter((n) => !lette.includes(n.id) && !lette.includes('*'));
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: non, nonLette: non.length }),
      'GET /notifiche': () =>
        json({
          notifiche: [notifica(N2, 'Fuori limite: Frigo carni', `/t/${T}/registri`, true)],
          nonLette: non.length,
        }),
      [`POST /notifiche/${N1}/letta`]: () => {
        lette.push(N1);
        return json({ nonLette: 1 });
      },
      'POST /notifiche/lette': () => {
        lette.push('*');
        return json({ nonLette: 0 });
      },
    };
    const g = mappa[k];
    return g
      ? Promise.resolve(g())
      : Promise.resolve(json({ errore: { codice: 'NON_TROVATO', messaggio: 'x' } }, 404));
  });
}
beforeEach(() => {
  lette = [];
});

describe('notifiche', () => {
  it('campanella con le non lette; aprirne una la segna letta e porta alla risorsa', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/altro`);
    fireEvent.click(await screen.findByRole('link', { name: 'Notifiche: 2 non lette' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Notifiche' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(
      await screen.findByRole('button', { name: /Nuova non conformità NC-2026-0001/ }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/nc/${NC}`);
    });
    expect(lette).toEqual([N1]);
  });

  it('segna tutte come lette; filtro "Tutte"', async () => {
    rispondi();
    await apriPagina(`/t/${T}/notifiche`);
    // Sul telefono (la forma dei test) le azioni della barra stanno nel menu (F-270).
    fireEvent.click(await screen.findByRole('button', { name: 'Altre azioni' }));
    fireEvent.click(screen.getByRole('button', { name: 'Segna tutte come lette' }));
    expect(await screen.findByText('Nessuna notifica da leggere.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Tutte' }));
    expect(await screen.findByText('Fuori limite: Frigo carni')).toBeDefined();
    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: 'Notifiche' }),
    ).toBeDefined();
  });
});
