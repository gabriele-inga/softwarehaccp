/** Pagina della sincronizzazione e banner della coda offline (F-095). */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../test/apri.js';
import { archivioInMemoria, coda, usaArchivio } from '../offline/coda.js';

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

const P = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const ALTRO = '9b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
const id = (n: number) => `${String(n).padStart(8, '0')}-4b5a-4c6d-8e7f-9a0b1c2d3e4f`;
const corpo = (n: number) => ({
  id: id(n),
  puntoId: P,
  eseguitaIl: '2026-10-06T08:00:00.000Z',
  valori: { eseguita: true },
});
const compilazione = {
  puntoId: P,
  sedeId: S,
  nome: 'Frigo 1',
  locale: null,
  attivo: true,
  configurato: true,
  valoriEsempio: false,
  apreNcAuto: false,
  campi: [],
  limiti: {},
  azioniCorrettive: [],
  fornitori: [],
  template: null,
};
let inviati: unknown[] = [];

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace(`/api/v1/t/${T}`, '')}`;
    if (init?.body) inviati.push(JSON.parse(String(init.body)));
    const mappa: Record<string, () => Response> = {
      'GET /api/v1/me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche/non-lette': () => json({ nonLette: 0 }),
      [`GET /sedi/${S}/compilazioni`]: () =>
        json({ versione: 'abcdef0123456789', compilazioni: [compilazione] }),
      [`POST /sedi/${S}/registrazioni/sync`]: () =>
        json({
          risultati: [
            {
              id: id(2),
              stato: 'errore',
              esito: null,
              errore: { codice: 'PUNTO_NON_CONFIGURATO', messaggio: 'Punto da configurare' },
            },
          ],
        }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(async () => {
  inviati = [];
  await usaArchivio(archivioInMemoria());
});

describe('sincronizzazione', () => {
  it('dati sul dispositivo, voci con errore (riprova/elimina) e voci di altri utenti', async () => {
    rispondi();
    await coda.aggiungi(T, S, corpo(1), { utenteId: ALTRO, nome: 'Frigo 2' });
    await coda.aggiungi(T, S, corpo(2), { utenteId: me.utente.id, nome: 'Frigo 1' });
    await apriPagina(`/t/${T}/sincronizzazione`);
    expect(
      await screen.findByText(/1 punto di controllo di Via Roma 1 salvato sul dispositivo il/),
    ).toBeDefined();
    expect(screen.getByText(/versione abcdef01/)).toBeDefined();
    // L'invio automatico manda solo la voce dell'utente della sessione.
    expect(await screen.findByText('Non accettata: Punto da configurare')).toBeDefined();
    expect(inviati).toEqual([{ registrazioni: [expect.objectContaining({ id: id(2) })] }]);
    expect(screen.getAllByText(/1 registrazione di un altro utente/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Frigo 2')).toBeNull();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    await waitFor(() => {
      expect(inviati).toHaveLength(2);
    });
    // F-270: la conferma è in pagina; «Tieni» la chiude senza toccare la coda.
    const conferma = vi.spyOn(window, 'confirm');
    fireEvent.click(await screen.findByRole('button', { name: 'Elimina' }));
    expect(screen.getByText(/Non sarà più inviata e non si potrà recuperare/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Tieni la registrazione' }));
    expect(screen.queryByText(/Non sarà più inviata/)).toBeNull();
    expect(coda.voci()).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Elimina' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sì, elimina dal dispositivo' }));
    expect(await screen.findByText('Nessuna registrazione da inviare.')).toBeDefined();
    expect(coda.voci().map((v) => v.id)).toEqual([id(1)]);
    expect(conferma).not.toHaveBeenCalled();
  });

  it('senza rete si compila con i dati del pacchetto salvato sul dispositivo', async () => {
    rispondi();
    const { unmount } = await apriPagina(`/t/${T}/sincronizzazione`);
    expect(await screen.findByText(/salvato sul dispositivo il/)).toBeDefined();
    unmount();
    // Ora la lettura del singolo punto non ha risposta: si usa la copia del pacchetto.
    await apriPagina(`/t/${T}/compila/${P}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Frigo 1' })).toBeDefined();
  });
});
