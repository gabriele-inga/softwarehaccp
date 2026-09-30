/** QR dei punti (F-036): link del QR tra le aziende dell'utente e scansione in-app. */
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

const T2 = '4f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const TOKEN = 'abcdef0123456789abcdef0123456789';
const meDue = {
  ...me,
  membership: [
    ...me.membership,
    { ...me.membership[0], id: '2b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f', tenantId: T2 },
  ],
};
let richieste: string[] = [];
function rispondi(trovatoIn: string | null) {
  fetchFinto.mockImplementation((url) => {
    const k = String(url).replace('/api/v1', '');
    richieste.push(k);
    const mappa: Record<string, () => Response> = {
      '/me': () => json(meDue),
      [`/t/${T}/contesto`]: () => json(contesto),
      [`/t/${T2}/contesto`]: () => json(contesto),
      [`/t/${T}/sedi`]: () => json({ sedi: [sede] }),
      [`/t/${T2}/sedi`]: () => json({ sedi: [sede] }),
      [`/t/${T}/sedi/${S}/oggi`]: () =>
        json({ data: '2026-09-30', daFare: [], mancati: [], fatti: [], aEvento: [] }),
      [`/t/${T}/sedi/${S}/piano-pulizie`]: () => json({ voci: [] }),
    };
    for (const t of [T, T2]) {
      mappa[`/t/${t}/qr/${TOKEN}`] = () =>
        trovatoIn === t
          ? json({ sedeId: S, puntoId: P1, nome: 'Frigo carni' })
          : json({ errore: { codice: 'NON_TROVATO', messaggio: 'Risorsa non trovata' } }, 404);
      mappa[`/t/${t}/sedi/${S}/punti-controllo/${P1}/compilazione`] = () =>
        json({
          puntoId: P1,
          sedeId: S,
          nome: 'Frigo carni',
          locale: null,
          attivo: true,
          configurato: true,
          valoriEsempio: false,
          apreNcAuto: false,
          campi: [{ chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false }],
          limiti: {},
          azioniCorrettive: [],
          fornitori: [],
        });
    }
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

describe('QR', () => {
  it('il link del QR cerca il punto nelle aziende dell’utente e apre il form', async () => {
    rispondi(T2);
    await apriPagina(`/q/${TOKEN}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Frigo carni' })).toBeDefined();
    expect(richieste).toContain(`/t/${T}/qr/${TOKEN}`);
    expect(richieste).toContain(`/t/${T2}/qr/${TOKEN}`);
    expect(localStorage.getItem(`haccp.sede.${T2}`)).toBe(S);
  });

  it('QR non accessibile: avviso, nessun form', async () => {
    rispondi(null);
    await apriPagina(`/q/${TOKEN}`);
    expect(await screen.findByText(/non corrisponde a un punto che puoi compilare/)).toBeDefined();
  });

  it('scansione con BarcodeDetector: il QR dell’etichetta apre il punto', async () => {
    rispondi(T);
    const ferma = vi.fn();
    vi.stubGlobal(
      'BarcodeDetector',
      class {
        detect() {
          return Promise.resolve([{ rawValue: `https://app.esempio.it/q/${TOKEN}` }]);
        }
      },
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: ferma }] }),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    await apriPagina(`/t/${T}/oggi`);
    fireEvent.click(await screen.findByRole('link', { name: 'Scansiona QR' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Frigo carni' })).toBeDefined();
    expect(ferma).toHaveBeenCalled();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});
