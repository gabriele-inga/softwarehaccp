/** Verbali di visita (F-436): nuovo verbale, bozza con rilievi e azioni, chiusura, azioni fatte. */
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
const VB = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R1 = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const A1 = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Carla',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'consulente',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
};
const contesto = (livello: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'consulente',
  sedi: [S],
  permessi: Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione: false }])),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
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
const verbale = (o: Record<string, unknown> = {}) => ({
  id: VB,
  sedeId: S,
  dataVisita: '2026-12-20',
  presenti: null,
  puntiVerificati: null,
  rilievi: [] as Record<string, unknown>[],
  azioni: [] as Record<string, unknown>[],
  note: null,
  stato: 'bozza',
  redattoDa: 'Carla',
  chiusoIl: null,
  chiusoDa: null,
  ...o,
});

let corpi: { k: string; corpo: unknown }[] = [];
let attuale = verbale();
function rispondi(livello = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const corpo =
      init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    if (corpo !== undefined) corpi.push({ k, corpo });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(livello)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/verbali`]: () => json({ verbali: [attuale] }),
      [`POST /sedi/${S}/verbali`]: () => json(attuale, 201),
      [`GET /sedi/${S}/verbali/${VB}`]: () => json(attuale),
      [`PUT /sedi/${S}/verbali/${VB}`]: () => {
        const c = corpo as { rilievi: { testo: string; apriNc: boolean }[] };
        attuale = verbale({
          ...(corpo as object),
          rilievi: c.rilievi.map((r) => ({ ...r, id: R1, ncId: null })),
        });
        return json(attuale);
      },
      [`POST /sedi/${S}/verbali/${VB}/chiudi`]: () => {
        attuale = verbale({
          ...attuale,
          stato: 'chiuso',
          chiusoIl: '2026-12-20T10:00:00.000Z',
          chiusoDa: 'Carla',
          rilievi: attuale.rilievi.map((r) => ({ ...r, ncId: NC })),
        });
        return json(attuale);
      },
      [`POST /sedi/${S}/verbali/${VB}/azioni/${A1}`]: () => {
        attuale = verbale({
          ...attuale,
          azioni: attuale.azioni.map((a) => ({ ...a, fattaIl: '2026-12-22' })),
        });
        return json(attuale);
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  attuale = verbale();
});

describe('verbali di visita', () => {
  it('«Nuovo verbale» crea la bozza e apre la scheda', async () => {
    rispondi();
    await apriPagina(`/t/${T}/verbali`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo verbale' }));
    expect(
      await screen.findByRole('heading', { name: 'Verbale di visita del 20/12/2026' }),
    ).toBeDefined();
    expect(corpi[0]).toMatchObject({
      k: `POST /sedi/${S}/verbali`,
      corpo: { rilievi: [], azioni: [] },
    });
  });

  it('bozza: rilievo con NC, salvataggio e chiusura con conferma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/verbali/${S}/${VB}`);
    fireEvent.change(await screen.findByLabelText('Presenti'), { target: { value: 'Titolare' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi un rilievo' }));
    fireEvent.change(screen.getByLabelText('Rilievo 1'), {
      target: { value: 'Guarnizione rovinata' },
    });
    fireEvent.click(screen.getByLabelText('Alla chiusura apri una non conformità'));
    fireEvent.click(screen.getByRole('button', { name: 'Salva la bozza' }));
    expect(await screen.findByText('Bozza salvata.')).toBeDefined();
    expect(corpi.at(-1)?.corpo).toMatchObject({
      presenti: 'Titolare',
      rilievi: [{ testo: 'Guarnizione rovinata', apriNc: true }],
    });
    expect((await axe.run(document.body)).violations.map((v) => v.id)).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Chiudi il verbale' }));
    const conferma = await screen.findByRole('dialog');
    expect(within(conferma).getByText(/Si aprirà 1 non conformità/)).toBeDefined();
    fireEvent.click(within(conferma).getByRole('button', { name: 'Chiudi il verbale' }));
    expect(await screen.findByRole('link', { name: 'Apri la non conformità' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Scarica il PDF' })).toBeDefined();
    await waitFor(() => {
      expect(corpi.map((c) => c.k)).toContain(`POST /sedi/${S}/verbali/${VB}/chiudi`);
    });
  });

  it('chiuso: l’azione si segna come fatta; chi legge soltanto non la segna', async () => {
    attuale = verbale({
      stato: 'chiuso',
      chiusoIl: '2026-12-20T10:00:00.000Z',
      chiusoDa: 'Carla',
      azioni: [
        {
          id: A1,
          descrizione: 'Cambiare la guarnizione',
          responsabile: 'Titolare',
          scadenza: '2027-01-10',
          rilievoId: null,
          fattaIl: null,
        },
      ],
    });
    rispondi();
    await apriPagina(`/t/${T}/verbali/${S}/${VB}`);
    fireEvent.click(await screen.findByLabelText('Segna come fatta: Cambiare la guarnizione'));
    expect(await screen.findByText(/Fatta il 22\/12\/2026/)).toBeDefined();
    expect(corpi.at(-1)?.corpo).toEqual({ fatta: true });

    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/verbali/${S}/${VB}`);
    expect(await screen.findByText('Cambiare la guarnizione')).toBeDefined();
    expect(screen.queryByLabelText(/Segna come fatta/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Salva la bozza' })).toBeNull();
  });
});
