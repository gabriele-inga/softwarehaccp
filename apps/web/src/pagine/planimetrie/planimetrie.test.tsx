/** F-226: planimetrie dei locali con attrezzature, punti, note e frecce di flusso. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';
import { puntoToccato } from './DisegnoPlanimetria.js';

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
const L1 = 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L2 = 'c2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const A1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const M = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PL = 'd1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Anna',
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
  dueFattori: { richiesta: false, attiva: false },
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'consulente',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'gestione', approvazione: false }]),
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
const locale = (id: string, nome: string, ordine: number) => ({
  id,
  sedeId: S,
  nome,
  ordine,
  archiviato: false,
});
const attrezzatura = {
  id: A1,
  sedeId: S,
  localeId: L1,
  nome: 'Forno',
  tipo: null,
  marcaModello: null,
  matricola: null,
  attiva: true,
};
const punto = {
  id: P1,
  sedeId: S,
  localeId: L1,
  modelloId: M,
  nome: 'Frigo carni',
  limiti: {},
  frequenza: null,
  apreNcAuto: false,
  gravitaNcId: null,
  azioniCorrettive: [],
  puntoCriticoCodice: null,
  qrToken: 'a'.repeat(64),
  attivo: true,
  configurato: false,
  valoriEsempio: false,
};
const salvata = {
  id: PL,
  localeId: L2,
  locale: 'Magazzino',
  fileId: null,
  url: null,
  proporzione: 0.7,
  marcatori: [
    {
      id: 'm1',
      tipo: 'attrezzatura',
      riferimentoId: A1,
      etichetta: 'Forno',
      x: 0.2,
      y: 0.2,
      inattivo: false,
    },
  ],
  flussi: [
    {
      id: 'f1',
      tipo: 'rifiuti',
      etichetta: 'Al deposito',
      punti: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    },
  ],
  note: 'Porta sul retro',
  aggiornatoIl: new Date().toISOString(),
};

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(puoModificare = true) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/locali`]: () =>
        json({ locali: [locale(L1, 'Cucina', 0), locale(L2, 'Magazzino', 1)] }),
      [`GET /sedi/${S}/attrezzature`]: () => json({ attrezzature: [attrezzatura] }),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [punto] }),
      [`GET /sedi/${S}/planimetrie`]: () =>
        json({ planimetrie: [salvata], planimetriaSedeFileId: null, puoModificare }),
      [`PUT /sedi/${S}/locali/${L1}/planimetria`]: () => {
        const c = corpi.at(-1)?.corpo as { marcatori: object[]; flussi: object[] };
        return json({
          ...salvata,
          id: 'd2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
          localeId: L1,
          locale: 'Cucina',
          marcatori: c.marcatori.map((m) => ({ ...m, etichetta: 'x', inattivo: false })),
          flussi: c.flussi,
          note: null,
        });
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('planimetrie dei locali', () => {
  it('il tocco è convertito in coordinate 0–1 rispetto alla pianta, entro i bordi', () => {
    const r = { left: 10, top: 20, width: 200, height: 100 };
    expect(puntoToccato({ clientX: 60, clientY: 45 }, r)).toEqual({ x: 0.25, y: 0.25 });
    expect(puntoToccato({ clientX: 500, clientY: 0 }, r)).toEqual({ x: 1, y: 0 });
    expect(puntoToccato({ clientX: 1, clientY: 1 }, { ...r, width: 0, height: 0 })).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('posiziona attrezzatura e nota con un tocco, disegna una freccia e salva', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/planimetrie`);
    expect(await screen.findByRole('heading', { name: 'Cucina' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Attrezzatura: scelta, "Posiziona", tocco sulla pianta.
    fireEvent.change(await screen.findByLabelText('Attrezzatura'), { target: { value: A1 } });
    fireEvent.click(screen.getByRole('button', { name: 'Posiziona sulla pianta' }));
    expect(screen.getByText('Tocca la pianta nel punto in cui si trova.')).toBeDefined();
    const pianta = screen.getByRole('img', { name: 'Pianta di Cucina: tocca per posizionare' });
    fireEvent.click(pianta, { clientX: 0, clientY: 0 });
    expect(screen.getAllByText('1. Forno').length).toBeGreaterThan(0);

    // Nota.
    fireEvent.change(screen.getByLabelText('Cosa aggiungere'), { target: { value: 'nota' } });
    fireEvent.change(screen.getByLabelText('Testo della nota'), {
      target: { value: 'Lavaggio mani' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Posiziona sulla pianta' }));
    fireEvent.click(screen.getByRole('img', { name: /tocca per posizionare/ }));
    expect(screen.getAllByText('2. Lavaggio mani').length).toBeGreaterThan(0);

    // Freccia dello sporco con due tappe.
    fireEvent.change(screen.getByLabelText('Tipo di flusso'), { target: { value: 'sporco' } });
    fireEvent.change(screen.getByLabelText('Descrizione (facoltativa)'), {
      target: { value: 'Stoviglie sporche' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Disegna la freccia' }));
    const fine = screen.getByRole('button', { name: 'Fine della freccia' });
    expect((fine as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('img', { name: /tocca per posizionare/ }));
    fireEvent.click(screen.getByRole('img', { name: /tocca per posizionare/ }));
    fireEvent.click(fine);
    expect(screen.getAllByText('Sporco: Stoviglie sporche').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('freccia-flusso')).toHaveLength(1);

    // Togli la nota e salva.
    fireEvent.click(screen.getByRole('button', { name: 'Togli Lavaggio mani' }));
    expect(screen.getByText('Ci sono modifiche non salvate.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Salva la planimetria' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PUT /sedi/${S}/locali/${L1}/planimetria`)?.corpo).toEqual({
        fileId: null,
        proporzione: 0.7,
        marcatori: [
          {
            id: expect.any(String),
            tipo: 'attrezzatura',
            riferimentoId: A1,
            etichetta: null,
            x: 0,
            y: 0,
          },
        ],
        flussi: [
          {
            id: expect.any(String),
            tipo: 'sporco',
            etichetta: 'Stoviglie sporche',
            punti: [
              { x: 0, y: 0 },
              { x: 0, y: 0 },
            ],
          },
        ],
        note: null,
      });
    });
    expect(await screen.findByText('Planimetria salvata.')).toBeDefined();
  });

  it('senza config_registri in gestione si consulta con la legenda', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/impostazioni/planimetrie`);
    fireEvent.change(await screen.findByLabelText('Locale'), { target: { value: L2 } });
    const pianta = await screen.findByRole('img', { name: 'Pianta di Magazzino' });
    expect(
      within(pianta.parentElement ?? document.body).getAllByTestId('marcatore-planimetria'),
    ).toHaveLength(1);
    expect(screen.getByText('1. Forno')).toBeDefined();
    expect(screen.getByText('Rifiuti: Al deposito')).toBeDefined();
    expect(screen.getByText('Porta sul retro')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Salva la planimetria' })).toBeNull();
  });
});
