/** Modalità ispezione (F-148). */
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

const ID = (n: number) => `${String(n).padStart(8, '0')}-4b5a-4c6d-8e7f-9a0b1c2d3e4f`;
const vista = (dal: string, al: string) => ({
  sedeId: S,
  dal,
  al,
  piani: [
    {
      id: ID(1),
      titolo: 'Piano HACCP',
      aziendale: true,
      versione: 2,
      approvataIl: '2026-09-01T10:00:00.000Z',
    },
  ],
  registri: [
    {
      puntoId: ID(2),
      punto: 'Frigo 1',
      registro: 'Temperature',
      numero: 3,
      nonConformi: 1,
      ultima: '2026-10-01T08:00:00.000Z',
    },
  ],
  nc: [
    {
      id: ID(3),
      codice: 'NC-2026-1',
      titolo: 'Frigo fuori temperatura',
      stato: 'aperta',
      rilevataIl: '2026-10-01T08:00:00.000Z',
    },
  ],
  documenti: [
    { id: ID(4), titolo: 'Analisi acqua', categoria: 'Analisi', aziendale: false, scadenza: null },
  ],
  attestati: null,
  ddt: [{ id: ID(5), numero: '145', data: '2026-09-30', fornitore: 'Latteria Rossi' }],
  lottiInGiacenza: 4,
  // F-174: manuale HACCP della sede in evidenza.
  manuale: {
    documentoId: ID(8),
    titolo: 'Manuale HACCP',
    versione: {
      numero: 3,
      fileId: ID(9),
      nomeFile: 'manuale.pdf',
      approvataIl: '2026-09-15T10:00:00.000Z',
    },
  },
  // F-173: pulizie e sanificazioni del periodo (2 mostrate di 250).
  pulizie: {
    totale: 250,
    voci: [
      {
        id: ID(10),
        voceId: ID(11),
        attivita: 'sanificazione',
        superficie: 'Taglieri',
        localeId: ID(12),
        locale: 'Cucina',
        prodotto: null,
        eseguitaIl: '2026-10-01T18:30:00.000Z',
        addettoId: ID(13),
        addetto: 'Ahmed Karim',
        tardiva: true,
        motivoRitardo: 'Rete assente',
        versione: 1,
      },
      {
        id: ID(14),
        voceId: ID(15),
        attivita: 'pulizia',
        superficie: 'Tavoli',
        localeId: null,
        locale: null,
        prodotto: null,
        eseguitaIl: '2026-09-30T18:30:00.000Z',
        addettoId: ID(16),
        addetto: 'Giulia Verdi',
        tardiva: false,
        motivoRitardo: null,
        versione: 1,
      },
    ],
  },
  // F-171: impresa, titolare e SCIA della sede.
  anagrafica: {
    ragioneSociale: 'Trattoria da Mario',
    piva: '12345678903',
    codiceFiscale: null,
    azienda: {
      titolareNome: 'Mario',
      titolareCognome: 'Rossi',
      titolareCodiceFiscale: null,
      titolareQualifica: 'Legale rappresentante',
      titolareTelefono: null,
      titolareEmail: null,
      sedeLegaleIndirizzo: 'Via Roma 1',
      sedeLegaleComune: 'Roma',
      sedeLegaleProvincia: 'RM',
      sedeLegaleCap: '00100',
      numeroRea: 'RM-1234567',
      cameraCommercio: 'Roma',
      pec: null,
    },
    visura: null,
    scia: {
      numeroProtocollo: 'PROT-42',
      dataPresentazione: '2026-03-15',
      comuneSuap: 'SUAP di Roma',
      attivitaDichiarate: null,
      riconoscimentoNumero: null,
      riconoscimentoData: null,
    },
    ricevuta: null,
  },
  verifiche: [
    {
      id: ID(7),
      titolo: 'Igiene generale',
      pianificataIl: '2026-09-30',
      stato: 'completata',
      eseguitaIl: '2026-09-30T08:00:00.000Z',
      nonConformi: 1,
    },
  ],
});
let corpi: { k: string; corpo: unknown }[] = [];
let chiamate: string[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    chiamate.push(k);
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/ispezione`]: () => json(vista('2026-09-03', '2026-10-02')),
      [`GET /sedi/${S}/ispezione?dal=2026-09-01&al=2026-10-02`]: () =>
        json(vista('2026-09-01', '2026-10-02')),
      [`POST /sedi/${S}/ispezione/avvio`]: () => new Response(null, { status: 204 }),
      [`GET /file/${ID(9)}/download`]: () =>
        json({ url: 'http://storage.test/manuale.pdf', scadeIl: new Date().toISOString() }),
      'POST /export': () =>
        json(
          {
            id: ID(6),
            tipo: 'pacchetto_ispezione',
            sedeId: S,
            dal: '2026-09-01',
            al: '2026-10-02',
            versione: null,
            stato: 'in_coda',
            creatoIl: new Date().toISOString(),
            completatoIl: null,
            scadeIl: null,
            impronta: null,
            url: null,
          },
          202,
        ),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  chiamate = [];
});

describe('modalità ispezione', () => {
  it('dal pulsante nell’intestazione: vista della sede, periodo, avvio e pacchetto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/oggi`);
    fireEvent.click(await screen.findByRole('link', { name: 'Mostra i registri a un ispettore' }));
    expect(await screen.findByText('Piano HACCP · versione 2')).toBeDefined();
    expect(screen.getByText('Temperature · Frigo 1')).toBeDefined();
    // F-171: impresa, titolare e SCIA della sede.
    expect(screen.getByRole('heading', { name: 'Impresa e sede' })).toBeDefined();
    expect(screen.getByText('Legale rappresentante: Mario Rossi')).toBeDefined();
    expect(screen.getByText('Sede legale: Via Roma 1, 00100 Roma (RM)')).toBeDefined();
    expect(screen.getByText('SCIA PROT-42')).toBeDefined();
    expect(screen.getByText('presentata il 15/03/2026 · SUAP di Roma')).toBeDefined();
    // F-174: il manuale della sede in evidenza, scaricabile.
    expect(screen.getByRole('heading', { name: 'Manuale HACCP della sede' })).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Apri Manuale HACCP' })).toBeDefined();
    expect(screen.getByText(/^Versione 3 in vigore · approvata il 0?15\/0?9\/2026$/)).toBeDefined();
    expect(
      screen.getByText(/^3 registrazioni · non conformi: 1 · ultima il 0?1\/10\/2026$/),
    ).toBeDefined();
    // F-173: pulizie e sanificazioni del periodo con addetto e inserimento tardivo.
    expect(screen.getByRole('heading', { name: 'Pulizie e sanificazioni' })).toBeDefined();
    expect(screen.getByText('Sanificazione · Taglieri · Cucina')).toBeDefined();
    expect(screen.getByText('01/10/2026, 20:30 · Ahmed Karim · inserita in ritardo')).toBeDefined();
    expect(screen.getByText('Pulizia · Tavoli')).toBeDefined();
    expect(screen.getByText('30/09/2026, 20:30 · Giulia Verdi')).toBeDefined();
    expect(screen.getByText('Mostrate le 2 più recenti di 250.')).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Apri lo storico completo' }).getAttribute('href'),
    ).toBe(`/t/${T}/pulizie/storico`);
    expect(screen.getByText('NC-2026-1 · Frigo fuori temperatura')).toBeDefined();
    expect(screen.getByText('Analisi · della sede · senza scadenza')).toBeDefined();
    expect(screen.getByText('DDT 145 del 30/09/2026')).toBeDefined();
    expect(screen.getByText('Lotti in giacenza: 4')).toBeDefined();
    expect(
      screen
        .getByRole('link', { name: 'Igiene generale · previsto il 30/09/2026' })
        .getAttribute('href'),
    ).toBe(`/t/${T}/verifiche/${ID(7)}`);
    expect(screen.getByText(/^completato il 0?30\/0?9\/2026 · 1 voce non conforme$/)).toBeDefined();
    // Senza permesso sugli attestati la sezione non c'è.
    expect(screen.queryByRole('heading', { name: 'Attestati di formazione validi' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/garantit|certificat/i);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    await waitFor(() => {
      expect(chiamate.filter((c) => c === `POST /sedi/${S}/ispezione/avvio`)).toHaveLength(1);
    });

    // F-270: la preparazione al controllo è una voce del menu, non un pulsante qui.
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: 'Preparazione al controllo' }),
    ).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('registri dal 03/09/2026 al 02/10/2026');
    // Nei test vale il telefono: il periodo sta dietro «Filtri».
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    const dal = screen.getByLabelText('Dal giorno') as HTMLInputElement;
    expect(dal.value).toBe('2026-09-03');
    fireEvent.change(dal, { target: { value: '2026-09-01' } });
    await waitFor(() => {
      expect(chiamate).toContain(`GET /sedi/${S}/ispezione?dal=2026-09-01&al=2026-10-02`);
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Prepara il pacchetto per l’ispezione (ZIP)' }),
    );
    expect(
      await screen.findByText(/Pacchetto in preparazione: lo trovi tra le esportazioni\./),
    ).toBeDefined();
    expect(corpi.find((c) => c.k === 'POST /export')?.corpo).toEqual({
      tipo: 'pacchetto_ispezione',
      sedeId: S,
      dal: '2026-09-01',
      al: '2026-10-02',
    });
  });
});
