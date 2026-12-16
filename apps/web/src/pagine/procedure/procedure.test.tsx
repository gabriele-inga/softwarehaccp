/**
 * Procedure operative (F-231): catalogo dei 26 modelli marcati "esempio" con filtro per tipologia,
 * adozione, modifica del testo e dei collegamenti, approvazione con firma, manuale e ispezione.
 */
import { CATALOGO_PROCEDURE, FUNZIONALITA, modelloProcedura } from '@haccp/shared';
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
const P = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const M = 'c1c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F1 = 'f1f00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const U = '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: { id: U, email: 'a@b.it', nome: 'Anna', cognome: null, emailVerificata: true },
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
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
};
const sede = {
  id: S,
  nome: 'Cucina centrale',
  indirizzo: null,
  comune: null,
  provincia: null,
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  giorniIspezione: null,
  archiviata: false,
};

const frigo = modelloProcedura('gestione-frigoriferi');
if (!frigo) throw new Error('modello mancante');
const contenuto = {
  titolo: frigo.titolo,
  tipologie: [...frigo.tipologie],
  sezioni: { ...frigo.sezioni },
  sezioniPiano: [{ chiave: 'prerequisiti', titolo: 'Programmi di prerequisiti' }],
  modelliRegistro: [{ id: M, nome: 'Temperature frigoriferi' }],
  puntiControllo: [],
};
const bozza = {
  id: P,
  sedeId: S,
  modello: { codice: frigo.codice, titolo: frigo.titolo, versioneCatalogo: '2026-12-11' },
  stato: 'bozza',
  archiviata: false,
  contenuto,
  inVigore: null,
  versioni: [],
  creataDa: 'Anna',
  aggiornataIl: '2026-12-11T10:00:00.000Z',
  puoScrivere: true,
  puoApprovare: true,
};
const versione = {
  id: V1,
  numero: 1,
  approvataIl: '2026-12-11T11:00:00.000Z',
  approvataDa: 'Anna',
  metodoFirma: 'conferma_autenticata',
  contenuto,
};
const riepilogo = {
  id: P,
  titolo: frigo.titolo,
  sedeId: S,
  modelloCodice: frigo.codice,
  tipologie: [...frigo.tipologie],
  stato: 'approvata',
  archiviata: false,
  inVigore: { numero: 1, titolo: frigo.titolo, approvataIl: '2026-12-11T11:00:00.000Z' },
  aggiornataIl: '2026-12-11T11:00:00.000Z',
};

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /procedure': () => json({ procedure: [riepilogo], puoScrivere: true }),
      'GET /procedure?archiviate=true': () => json({ procedure: [riepilogo], puoScrivere: true }),
      'GET /procedure?tipologia=negozio': () => json({ procedure: [], puoScrivere: true }),
      [`GET /procedure?sede=${S}&inVigore=true`]: () =>
        json({ procedure: [riepilogo], puoScrivere: true }),
      'POST /procedure': () => json(bozza, 201),
      [`GET /procedure/${P}`]: () => json(bozza),
      [`PUT /procedure/${P}`]: () => json(bozza),
      'GET /modelli-registro': () =>
        json({
          modelli: [
            {
              id: M,
              tipo: 'temperatura',
              nome: 'Temperature frigoriferi',
              template: 'temperatura',
              versione: 1,
              campi: [],
              attivo: true,
            },
          ],
        }),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [] }),
      'POST /firme': () =>
        json(
          {
            id: F1,
            entitaTipo: 'procedura',
            entitaId: P,
            azione: 'approva',
            utente: { id: U, nome: 'Anna' },
            firmataIl: '2026-12-11T11:00:00.000Z',
            metodo: 'conferma_autenticata',
            hashContenuto: 'a'.repeat(64),
            immagineFileId: null,
          },
          201,
        ),
      [`POST /procedure/${P}/approva`]: () =>
        json({ ...bozza, stato: 'approvata', inVigore: versione, versioni: [versione] }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

const accessibile = async () => {
  const esito = await axe.run(document.documentElement, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
};

describe('procedure operative', () => {
  it('F-270: elenco per primo, filtro per tipologia e catalogo dei 26 modelli nel pannello', async () => {
    rispondi();
    await apriPagina(`/t/${T}/procedure`);
    // In pagina ci sono solo le procedure dell'azienda: niente catalogo né modulo già aperti.
    const elenco = await screen.findByRole('list', { name: 'Procedure dell’azienda' });
    expect(within(elenco).getByText(/In vigore: versione 1 del/)).toBeDefined();
    expect(screen.getByText('1 procedura')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('1. Igiene personale')).toBeNull();
    await accessibile();

    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Tipologia di attività'), {
      target: { value: 'negozio' },
    });
    expect(await screen.findByText('Nessuna procedura con questi filtri.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    expect(await screen.findByRole('list', { name: 'Procedure dell’azienda' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    fireEvent.click(screen.getByText('Catalogo dei modelli'));
    const pannello = await screen.findByRole('dialog');
    const catalogo = within(pannello).getByRole('list', { name: 'Catalogo dei modelli' });
    expect(within(catalogo).getAllByText('Esempio')).toHaveLength(CATALOGO_PROCEDURE.length);
    expect(within(pannello).getByText('26 modelli')).toBeDefined();
    expect(within(catalogo).getByText(/Adottata 1 volta/)).toBeDefined();
    await accessibile();

    // Filtro "Negozio" del catalogo: niente cottura.
    fireEvent.change(within(pannello).getByLabelText('Tipologia di attività'), {
      target: { value: 'negozio' },
    });
    expect(within(catalogo).queryByText('10. Cottura')).toBeNull();
    expect(within(catalogo).getByText('1. Igiene personale')).toBeDefined();

    // «Adotta» porta al modulo con il modello già scelto: il titolo non serve.
    fireEvent.click(within(catalogo).getByRole('button', { name: 'Adotta «Igiene personale»' }));
    const modulo = await screen.findByRole('form', { name: 'Nuova procedura' });
    expect((within(modulo).getByLabelText('Modello di partenza') as HTMLSelectElement).value).toBe(
      'igiene-personale',
    );
    expect(within(modulo).queryByLabelText('Titolo della procedura')).toBeNull();
    expect((within(modulo).getByLabelText('Per quale sede') as HTMLSelectElement).value).toBe(S);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Adotta il modello' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /procedure')?.corpo).toEqual({
        modelloCodice: 'igiene-personale',
        sedeId: S,
      });
    });
    // Si apre la procedura nata dal modello.
    expect(await screen.findByText(/Nata dal modello di esempio/)).toBeDefined();
  });

  it('F-270: «Nuova procedura» senza modello chiede il titolo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/procedure`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova procedura' }));
    const modulo = await screen.findByRole('form', { name: 'Nuova procedura' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Crea' }));
    expect(await within(modulo).findByText('Campo obbligatorio')).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(within(modulo).getByLabelText('Titolo della procedura'), {
      target: { value: 'Apertura del locale' },
    });
    fireEvent.change(within(modulo).getByLabelText('Per quale sede'), {
      target: { value: 'aziendale' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Crea' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /procedure')?.corpo).toEqual({
        titolo: 'Apertura del locale',
        sedeId: null,
      });
    });
  });

  it('modifica del testo e dei collegamenti, poi approvazione con la firma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/procedure/${P}`);
    expect(await screen.findByText(/Testo di partenza di esempio/)).toBeDefined();
    expect(screen.getByText('Temperature frigoriferi')).toBeDefined();
    expect(screen.getByText('Bozza')).toBeDefined();
    await accessibile();

    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Modifica' }));
    const modulo = screen.getByRole('form', { name: 'Modifica' });
    fireEvent.change(within(modulo).getByLabelText('Scopo'), {
      target: { value: 'Tenere sotto controllo i frigoriferi della cucina.' },
    });
    fireEvent.click(within(modulo).getByLabelText('Punti critici e di controllo'));
    fireEvent.click(within(modulo).getByLabelText('Negozio'));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PUT /procedure/${P}`)?.corpo).toMatchObject({
        titolo: frigo.titolo,
        sezioni: { scopo: 'Tenere sotto controllo i frigoriferi della cucina.' },
        sezioniPiano: ['prerequisiti', 'punti_critici'],
        modelliRegistro: [M],
        puntiControllo: [],
      });
    });
    const inviato = corpi.find((c) => c.k === `PUT /procedure/${P}`)?.corpo as {
      tipologie: string[];
    };
    // Il modello è proposto a tutte le tipologie: togliere "Negozio" la toglie dalle etichette.
    expect(inviato.tipologie).not.toContain('negozio');
    expect(inviato.tipologie).toContain('ristorante');
    expect(await screen.findByText('Procedura salvata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Approva con firma' }));
    expect(await screen.findByText(/Diventa la versione 1 in vigore/)).toBeDefined();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Firma' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /procedure/${P}/approva`)?.corpo).toEqual({
        firmaId: F1,
      });
    });
    expect(corpi.find((c) => c.k === 'POST /firme')?.corpo).toMatchObject({
      entitaTipo: 'procedura',
      entitaId: P,
      azione: 'approva',
    });
  });
});
