/** Esportazioni PDF (F-076): richiesta, stato in preparazione e collegamento per scaricare. */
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

const E = 'e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let corpi: { k: string; corpo: unknown }[] = [];
let stato = 'nessuna';
/** F-298: elenco preparato dalla prova (al posto della voce di prova). */
let elencoFisso: unknown[] | null = null;
function rispondi(livello = 'scrittura', capacita: string[] = []) {
  const ctx = {
    ...contesto,
    capacita,
    permessi: { ...contesto.permessi, export: { livello, approvazione: false } },
  };
  const voce = () => ({
    id: E,
    tipo: 'prova',
    sedeId: null,
    dal: null,
    al: null,
    versione: null,
    stato,
    creatoIl: '2026-10-02T08:00:00.000Z',
    completatoIl: stato === 'completato' ? '2026-10-02T08:00:05.000Z' : null,
    scadeIl: stato === 'completato' ? '2026-10-09T08:00:05.000Z' : null,
    impronta: stato === 'completato' ? 'a'.repeat(64) : null,
    url: stato === 'completato' ? 'http://storage.test/prova.pdf' : null,
  });
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /export': () => json({ export: elencoFisso ?? (stato === 'nessuna' ? [] : [voce()]) }),
      'POST /export': () => {
        stato = 'in_coda';
        return json(voce(), 202);
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  stato = 'nessuna';
  elencoFisso = null;
});

describe('esportazioni', () => {
  it('richiesta del PDF di prova, preparazione e scaricamento', async () => {
    rispondi();
    await apriPagina(`/t/${T}/esportazioni`);
    expect(await screen.findByText('Nessuna esportazione richiesta.')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // F-270: prima l'elenco; la richiesta sta nel pannello laterale.
    expect(screen.queryByLabelText('Cosa esportare')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova esportazione' }));
    fireEvent.change(screen.getByLabelText('Cosa esportare'), {
      target: { value: 'pacchetto_ispezione' },
    });
    expect(screen.getByText(/Un file ZIP con il piano HACCP in vigore/)).toBeDefined();
    fireEvent.change(screen.getByLabelText('Dal giorno'), { target: { value: '2026-09-01' } });
    fireEvent.change(screen.getByLabelText('Al giorno (compreso)'), {
      target: { value: '2026-09-30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Prepara l’esportazione' }));
    expect(await screen.findByText('In preparazione…')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi).toEqual([
      {
        k: 'POST /export',
        corpo: { tipo: 'pacchetto_ispezione', sedeId: S, dal: '2026-09-01', al: '2026-09-30' },
      },
    ]);
    stato = 'completato';
    // F-237: si apre nel visualizzatore (nessun collegamento diretto allo storage).
    expect(
      await screen.findByRole('button', { name: 'Apri PDF di prova' }, { timeout: 5000 }),
    ).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Scarica' })).toBeNull();
    expect(screen.getByText('Pronto')).toBeDefined();
    expect(screen.getByText(/^scaricabile fino al 09\/10\/26/)).toBeDefined();
  });

  it('solo lettura: niente richiesta', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/esportazioni`);
    expect(await screen.findByText('Nessuna esportazione richiesta.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuova esportazione' })).toBeNull();
    await waitFor(() => {
      expect(corpi).toEqual([]);
    });
  });

  it('export completo (F-080) solo con la capacità dell’Amministratore', async () => {
    rispondi('scrittura', ['export_completo']);
    await apriPagina(`/t/${T}/esportazioni`);
    fireEvent.click(await screen.findByRole('button', { name: 'Tutti i dati dell’azienda' }));
    expect(screen.getByText(/Non contiene password, PIN né codici di accesso/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Prepara l’export completo' }));
    await waitFor(() => {
      expect(corpi).toEqual([{ k: 'POST /export', corpo: { tipo: 'completo' } }]);
    });
  });

  it('senza capacità: niente export completo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/esportazioni`);
    expect(await screen.findByRole('button', { name: 'Nuova esportazione' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Tutti i dati dell’azienda' })).toBeNull();
  });

  it('F-298: ogni riga dice a che cosa si riferisce il file', async () => {
    const riga = (id: string, tipo: string, altro: Record<string, unknown>) => ({
      id,
      tipo,
      sedeId: null,
      dal: null,
      al: null,
      versione: null,
      stato: 'in_coda',
      creatoIl: '2026-12-22T08:00:00.000Z',
      completatoIl: null,
      scadeIl: null,
      impronta: null,
      url: null,
      riferimento: null,
      lotto: null,
      ...altro,
    });
    elencoFisso = [
      riga('e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'etichetta_prodotto', {
        riferimento: 'Torta di mele',
        lotto: 'L-1',
      }),
      riga('e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'etichetta_prodotto', {
        riferimento: 'Pane al farro',
        lotto: 'L-2',
      }),
      riga('e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'allergeni_menu', {
        riferimento: 'Menu pranzo',
        versione: 3,
      }),
      riga('e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'scheda_prodotto', {}),
      riga('e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'registri', {
        sedeId: S,
        riferimento: 'Via Roma 1',
        dal: '2026-12-01',
        al: '2026-12-22',
      }),
    ];
    rispondi();
    await apriPagina(`/t/${T}/esportazioni`);
    expect((await screen.findAllByText(/Torta di mele · lotto L-1/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Pane al farro · lotto L-2/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Menu pranzo · versione 3/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/tutti i prodotti attivi/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Via Roma 1/).length).toBeGreaterThan(0);
  });
});
