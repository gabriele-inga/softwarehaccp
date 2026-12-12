/** Lotti in giacenza e materie prime (F-139). */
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

const MP = 'c0c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FORN = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PAG = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const ddt = (numero: string, data: string) => ({
  id:
    numero === 'DDT 9'
      ? 'd2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f'
      : 'd1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  sedeId: S,
  numero,
  data,
  fornitoreId: FORN,
  fornitore: 'Latteria Rossi',
  registrazioneId: null,
  pagine: [PAG],
  note: null,
});
let corpi: { k: string; corpo: unknown }[] = [];
let esaurito = false;
let materie: Record<string, unknown>[] = [];
let ricette: Record<string, unknown>[] = [];
let preparazioni: Record<string, unknown>[] = [];
const RIC = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PREP = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const lotto = () => ({
  id: L1,
  sedeId: S,
  materiaPrimaId: MP,
  materia: 'Mozzarella',
  codice: 'L123',
  scadenza: '2026-10-15',
  tipoScadenza: 'tmc',
  quantita: 2.5,
  unita: 'kg',
  fornitoreId: FORN,
  fornitore: 'Latteria Rossi',
  registrazioneId: null,
  ricevutoIl: '2026-10-02T08:00:00.000Z',
  esaurito,
});
function rispondi(livello = 'scrittura') {
  const ctx = {
    ...contesto,
    permessi: {
      ...contesto.permessi,
      registri: { livello, approvazione: false },
      anagrafica: { livello, approvazione: false },
    },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/lotti?giacenza=true`]: () => json({ lotti: esaurito ? [] : [lotto()] }),
      [`GET /sedi/${S}/lotti`]: () => json({ lotti: [lotto()] }),
      [`POST /sedi/${S}/lotti/${L1}/esaurito`]: () => {
        esaurito = (corpi.at(-1)?.corpo as { esaurito: boolean }).esaurito;
        return new Response(null, { status: 204 });
      },
      'GET /materie-prime': () => json({ materie }),
      [`GET /sedi/${S}/ddt`]: () =>
        json({ ddt: [ddt('DDT 145', '2026-10-01'), ddt('DDT 9', '2026-09-01')] }),
      [`GET /sedi/${S}/ddt?numero=145`]: () => json({ ddt: [ddt('DDT 145', '2026-10-01')] }),
      [`GET /file/${PAG}/download`]: () =>
        json({ url: 'http://storage.test/ddt.jpg', scadeIl: new Date().toISOString() }),
      'GET /fornitori': () =>
        json({
          fornitori: [
            {
              id: FORN,
              ragioneSociale: 'Latteria Rossi',
              partitaIva: null,
              categorie: [],
              contatti: { referente: null, telefono: null, email: null },
              note: null,
              attivo: true,
              tipo: null,
              indirizzo: null,
              stabilimento: null,
              numeroRegistrazione: null,
              numeroRiconoscimento: null,
              numeroVerificatoIl: null,
              numeroVerificatoDove: null,
              origineAnimale: false,
              trasporto: null,
              temperaturaControllata: null,
              acquistoOccasionale: false,
              statoQualifica: null,
              prossimaRivalutazioneIl: null,
            },
          ],
        }),
      'GET /ricette': () => json({ ricette }),
      'GET /ricette?tutte=true': () => json({ ricette }),
      'POST /ricette': () => {
        const c = corpi.at(-1)?.corpo as Record<string, unknown>;
        const r = { id: RIC, note: null, attiva: true, ...c };
        ricette = [r];
        return json(r, 201);
      },
      [`GET /sedi/${S}/preparazioni`]: () => json({ preparazioni }),
      [`GET /sedi/${S}/lotti?codice=L12`]: () => json({ lotti: [lotto()] }),
      [`GET /sedi/${S}/preparazioni?cerca=L12`]: () => json({ preparazioni: [] }),
      [`GET /sedi/${S}/lotti/${L1}/tracciabilita`]: () =>
        json({
          lotto: lotto(),
          preparazione: null,
          aMonte: { lotti: [], preparazioni: [] },
          aValle: [
            {
              id: PREP,
              nome: 'Pizza margherita',
              lottoInterno: '20261002-1',
              preparataIl: '2026-10-02T10:00:00.000Z',
              livello: 1,
            },
          ],
        }),
      'GET /gravita-nc': () => json({ gravita: [] }),
      [`POST /sedi/${S}/preparazioni`]: () => {
        const c = corpi.at(-1)?.corpo as { nome: string; preparataIl: string };
        const p = {
          id: PREP,
          sedeId: S,
          nome: c.nome,
          ricetta: 'Pizza margherita',
          lottoInterno: '20261002-1',
          preparataIl: c.preparataIl,
          quantita: null,
          unita: null,
          note: null,
          operatore: 'Ahmed',
        };
        preparazioni = [{ ...p, numeroIngredienti: 1 }];
        return json({ ...p, ingredienti: [] }, 201);
      },
      'POST /materie-prime': () => {
        const c = corpi.at(-1)?.corpo as Record<string, unknown>;
        const m = { id: MP, categoria: null, unita: null, fornitori: [], ...c, attiva: true };
        materie = [m];
        return json(m, 201);
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  esaurito = false;
  materie = [];
  ricette = [];
  preparazioni = [];
});

describe('lotti e materie prime', () => {
  it('giacenza della sede con TMC, quantità e fornitore; segna esaurito', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti`);
    expect(await screen.findByText('Mozzarella · lotto L123')).toBeDefined();
    expect(
      screen.getByText(
        'da consumarsi preferibilmente entro il 15/10/2026 · 2,5 kg · Latteria Rossi · ricevuto il 02/10/2026',
      ),
    ).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(
      screen.getByRole('button', { name: 'Segna esaurito il lotto L123 di Mozzarella' }),
    );
    expect(await screen.findByText('Nessun lotto in giacenza.')).toBeDefined();
    expect(corpi).toEqual([
      { k: `POST /sedi/${S}/lotti/${L1}/esaurito`, corpo: { esaurito: true } },
    ]);
  });

  it('sola lettura: niente comandi', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/lotti`);
    expect(await screen.findByText('Mozzarella · lotto L123')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Segna esaurito/ })).toBeNull();
  });

  it('materie prime: nuova con fornitore abituale', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    expect(await screen.findByText('Nessuna materia prima.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Mozzarella' } });
    fireEvent.change(screen.getByLabelText('Unità di misura (facoltativa, es. kg)'), {
      target: { value: 'kg' },
    });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Latteria Rossi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /materie-prime')?.corpo).toEqual({
        nome: 'Mozzarella',
        categoria: null,
        unita: 'kg',
        fornitori: [FORN],
      });
    });
    expect(await screen.findByRole('button', { name: 'Disattiva Mozzarella' })).toBeDefined();
  });

  it('archivio DDT (F-140): elenco con le pagine e ricerca per numero', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/ddt`);
    expect(await screen.findByText('DDT DDT 145 del 01/10/2026')).toBeDefined();
    expect(screen.getByText('DDT DDT 9 del 01/09/2026')).toBeDefined();
    await waitFor(() => {
      expect(screen.getAllByRole('img', { name: /Pagina 1 del DDT/ })[0]?.getAttribute('src')).toBe(
        'http://storage.test/ddt.jpg',
      );
    });
    const numero = screen.getByLabelText('Numero');
    fireEvent.change(numero, { target: { value: '145' } });
    fireEvent.blur(numero);
    await waitFor(() => {
      expect(screen.queryByText('DDT DDT 9 del 01/09/2026')).toBeNull();
    });
  });

  it('ricette (F-142): nuova con le materie prime come ingredienti', async () => {
    rispondi();
    materie = [
      { id: MP, nome: 'Mozzarella', categoria: null, unita: 'kg', fornitori: [], attiva: true },
    ];
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    expect(await screen.findByText('Nessuna ricetta.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nome della ricetta'), {
      target: { value: 'Pizza margherita' },
    });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Mozzarella' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la ricetta' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /ricette')?.corpo).toEqual({
        nome: 'Pizza margherita',
        ingredienti: [MP],
      });
    });
    expect(await screen.findByRole('button', { name: 'Disattiva Pizza margherita' })).toBeDefined();
  });

  it('preparazioni (F-142): dalla ricetta si sceglie il lotto e si ottiene il lotto interno', async () => {
    rispondi();
    ricette = [{ id: RIC, nome: 'Pizza margherita', ingredienti: [MP], note: null, attiva: true }];
    await apriPagina(`/t/${T}/preparazioni`);
    expect(await screen.findByText('Nessuna preparazione registrata.')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    await screen.findByRole('option', { name: 'Pizza margherita' });
    fireEvent.change(screen.getByLabelText('Ricetta (facoltativa)'), { target: { value: RIC } });
    expect((screen.getByLabelText('Cosa hai preparato') as HTMLInputElement).value).toBe(
      'Pizza margherita',
    );
    await screen.findByRole('option', { name: 'Mozzarella · lotto L123 · scad. 15/10/2026' });
    fireEvent.change(screen.getByLabelText('Ingrediente 1'), { target: { value: `l:${L1}` } });
    fireEvent.click(screen.getByRole('button', { name: 'Registra la preparazione' }));
    expect(
      await screen.findByText('Preparazione registrata: lotto interno 20261002-1.'),
    ).toBeDefined();
    const corpo = corpi.find((c) => c.k === `POST /sedi/${S}/preparazioni`)?.corpo as Record<
      string,
      unknown
    >;
    expect(corpo).toMatchObject({
      ricettaId: RIC,
      nome: 'Pizza margherita',
      ingredienti: [{ lottoId: L1 }],
      quantita: null,
    });
    await waitFor(() => {
      expect(
        screen
          .getAllByText('Pizza margherita · lotto 20261002-1')
          .some((e) => e.tagName === 'SPAN'),
      ).toBe(true);
    });
  });

  it('tracciabilità (F-143): ricerca del lotto, catena a valle, CSV e NC proposta', async () => {
    rispondi();
    await apriPagina(`/t/${T}/tracciabilita`);
    fireEvent.change(await screen.findByLabelText('Codice del lotto, lotto interno o nome'), {
      target: { value: 'L12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Mozzarella · lotto L123' }));
    expect(
      await screen.findByRole('heading', { name: 'A valle: preparazioni che lo contengono' }),
    ).toBeDefined();
    expect(
      screen.getByRole('link', { name: /Pizza margherita · lotto 20261002-1 · 02\/10\/2026/ }),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Scarica l’elenco (CSV)' }).getAttribute('href')).toBe(
      `/api/v1/t/${T}/sedi/${S}/lotti/${L1}/tracciabilita.csv`,
    );
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('link', { name: 'Apri una non conformità' }));
    expect(((await screen.findByLabelText(/Titolo/)) as HTMLInputElement).value).toBe(
      'Possibile richiamo: lotto L123',
    );
    expect((screen.getByLabelText(/Descrizione/) as HTMLTextAreaElement).value).toBe(
      'Origine: Mozzarella · lotto L123. Preparazioni coinvolte a valle: Pizza margherita · lotto 20261002-1.',
    );
  });
});
