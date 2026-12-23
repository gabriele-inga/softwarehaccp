/**
 * Lotti in giacenza e materie prime (F-139); durata e scorta minima (F-241); scheda ed etichetta
 * con QR del lotto (F-242).
 */
import { FUNZIONALITA } from '@haccp/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axe from 'axe-core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';
import { LottiRicevimento } from './LottiRicevimento.js';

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

const MP = 'c0c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FORN = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PAG = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let ddtConPagine = [PAG];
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
  pagine: ddtConPagine,
  note: null,
});
let corpi: { k: string; corpo: unknown }[] = [];
let esaurito = false;
let altri: Record<string, unknown>[] = [];
let materie: Record<string, unknown>[] = [];
let schedaRifiutata = false;
let ricette: Record<string, unknown>[] = [];
let preparazioni: Record<string, unknown>[] = [];
let scorte: Record<string, unknown>[] = [];
/** F-242: stampe registrate dell'etichetta del lotto (dal finto api). */
let stampe = 0;
const ALTRO = 'a2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const QR = 'data:image/svg+xml;base64,PHN2Zy8+';
/** F-240: codice interno del lotto (la scheda lo mostra come «Lotto interno», issue #186). */
const INTERNO = 'MP261003-MOZ-01';
let interno: string | null = INTERNO;
const scheda = () => ({
  ...lotto(),
  codiceInterno: interno,
  url: `http://localhost:5173/t/${T}/lotti/${S}/${L1}`,
  qr: QR,
  stampe,
  ultimaStampa: stampe > 0 ? '2026-10-03T09:30:00.000Z' : null,
});
const scorta = (minimo: number) => ({
  materiaPrimaId: MP,
  materia: 'Mozzarella',
  attiva: true,
  minimo,
  unita: 'kg',
  giacenza: 2.5,
  lottiConteggiati: 1,
  lottiNonConfrontabili: 1,
  sottoScorta: 2.5 < minimo,
  aggiornatoIl: '2026-10-02T08:00:00.000Z',
});
const RIC = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PREP = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
// F-405: lotti di produzione a valle (frolla → crostata) e cliente raggiunto.
const FROLLA = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const CROSTATA = 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const CLIENTE = 'e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const nodoValle = (
  id: string,
  padreId: string,
  livello: number,
  codice: string,
  prodotto: string,
) => ({
  id,
  padreId,
  livello,
  codice,
  prodotto,
  prodottoIl: '2026-10-03',
  scadenza: null,
  quantitaUsata: 1,
  stato: 'rilasciato',
});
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
  bloccato: false,
  codiceInterno: null,
  motivoBlocco: null,
});
function rispondi(livello = 'scrittura', anagrafica = livello) {
  const ctx = {
    ...contesto,
    permessi: {
      ...contesto.permessi,
      registri: { livello, approvazione: false },
      anagrafica: { livello: anagrafica, approvazione: false },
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
      [`GET /sedi/${S}/lotti?giacenza=true`]: () =>
        json({ lotti: esaurito ? [] : [lotto(), ...altri] }),
      [`GET /sedi/${S}/lotti`]: () => json({ lotti: [lotto(), ...altri] }),
      [`POST /sedi/${S}/lotti/${L1}/esaurito`]: () => {
        esaurito = (corpi.at(-1)?.corpo as { esaurito: boolean }).esaurito;
        return new Response(null, { status: 204 });
      },
      [`GET /sedi/${S}/lotti/${L1}`]: () => json(scheda()),
      [`GET /sedi/${S}/lotti/${ALTRO}`]: () =>
        json({ errore: { codice: 'NON_TROVATO', messaggio: 'Risorsa non trovata' } }, 404),
      [`POST /sedi/${S}/lotti/${L1}/etichetta`]: () => {
        const c = corpi.at(-1)?.corpo as { copie: number };
        const ristampa = stampe > 0;
        stampe += 1;
        return json({ scheda: scheda(), copie: c.copie, formato: null, ristampa }, 201);
      },
      'GET /etichette/formati': () => json({ formati: [] }),
      'GET /materie-prime': () => json({ materie }),
      [`GET /sedi/${S}/scorte-minime`]: () => json({ scorte }),
      [`GET /sedi/${S}/scorte-minime?sottoScorta=true`]: () =>
        json({ scorte: scorte.filter((x) => x['sottoScorta']) }),
      [`PUT /sedi/${S}/scorte-minime/${MP}`]: () => {
        const c = corpi.at(-1)?.corpo as { minimo: number };
        scorte = [scorta(c.minimo)];
        return json(scorte[0]);
      },
      [`DELETE /sedi/${S}/scorte-minime/${MP}`]: () => {
        scorte = [];
        return new Response(null, { status: 204 });
      },
      [`PATCH /materie-prime/${MP}`]: () => {
        const c = corpi.at(-1)?.corpo as Record<string, unknown>;
        materie = materie.map((m) => ({ ...m, ...c }));
        return json(materie[0]);
      },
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
      // ── corsia B ── F-315: le materie prime proposte vengono dalla composizione della ricetta.
      [`GET /ricette/${RIC}`]: () =>
        json({
          ...ricette[0],
          composizione: [
            {
              posizione: 0,
              materiaPrimaId: MP,
              sottoRicettaId: null,
              nome: 'Mozzarella',
              quantita: 100,
              unita: 'g',
            },
          ],
          usataIn: [],
        }),
      // ── fine corsia B ──
      'POST /ricette': () => {
        const c = corpi.at(-1)?.corpo as Record<string, unknown>;
        const r = { id: RIC, note: null, attiva: true, ...c };
        ricette = [r];
        return json(r, 201);
      },
      [`GET /sedi/${S}/preparazioni`]: () => json({ preparazioni }),
      [`GET /sedi/${S}/lotti?codice=L12`]: () => json({ lotti: [lotto()] }),
      [`GET /sedi/${S}/preparazioni?cerca=L12`]: () => json({ preparazioni: [] }),
      [`GET /sedi/${S}/tracciabilita/cerca?q=L12`]: () =>
        json({ lottiMateria: [], lottiProduzione: [] }),
      [`GET /sedi/${S}/lotti?codice=CROST`]: () => json({ lotti: [] }),
      [`GET /sedi/${S}/preparazioni?cerca=CROST`]: () => json({ preparazioni: [] }),
      [`GET /sedi/${S}/tracciabilita/cerca?q=CROST`]: () =>
        json({
          lottiMateria: [],
          lottiProduzione: [
            {
              id: CROSTATA,
              codice: 'CROST-01',
              prodotto: 'Crostata',
              prodottoIl: '2026-10-03',
              scadenza: null,
              stato: 'rilasciato',
            },
          ],
        }),
      [`GET /sedi/${S}/tracciabilita?lottoId=${L1}`]: () =>
        json({
          origine: {
            tipo: 'materia',
            id: L1,
            codice: 'L123',
            nome: 'Mozzarella',
            fornitore: null,
            data: '2026-10-01',
            scadenza: null,
            stato: 'in_giacenza',
          },
          direzione: 'valle',
          monte: [],
          valle: [
            nodoValle(FROLLA, L1, 1, 'FROLLA-01', 'Frolla'),
            nodoValle(CROSTATA, FROLLA, 2, 'CROST-01', 'Crostata'),
          ],
          preparazioni: [],
          spedizioni: [],
          riepilogo: {
            lotti: [],
            clienti: [
              {
                clienteId: CLIENTE,
                cliente: 'Bar Centrale',
                citta: null,
                email: null,
                telefono: null,
                spedizioni: 1,
                quantita: [],
              },
            ],
            fornitori: [],
            quantitaSpedita: [],
          },
        }),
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
        const m = { categoria: null, unita: null, fornitori: [], ...c, id: MP, attiva: true };
        materie = [m];
        return json(m, 201);
      },
      // F-297: «Cerca ingrediente» nella nuova materia prima e scheda salvata dopo la creazione.
      'GET /banca-dati/alimenti?q=mozarella': () =>
        json({
          alimenti: [
            {
              fonte: 'usav',
              codice: '82',
              nome: 'Mozzarella',
              altroNome: null,
              categoria: 'Latte e prodotti di latte/Formaggio fresco e quark',
              riferimento: '100g',
              valori: {
                energia_kj: { valore: 1060, nota: null },
                energia_kcal: { valore: 256, nota: null },
                grassi: { valore: 19.5, nota: null },
                carboidrati: { valore: 0, nota: 'tracce' },
                sale: { valore: 0.4, nota: null },
              },
            },
          ],
          altri: false,
        }),
      [`PUT /materie-prime/${MP}/scheda`]: () =>
        schedaRifiutata
          ? json({ errore: { codice: 'NON_AUTORIZZATO', messaggio: 'Non autorizzato' } }, 403)
          : json({
              materiaPrimaId: MP,
              nome: 'Mozzarella',
              unita: null,
              attiva: true,
              nutrienti: {},
              riferimentoNutrienti: '100g',
              baseNutrienti: 'dati_generali',
              fonteNutrienti: null,
              allergeni: null,
              tracce: null,
              fonteAllergeni: null,
              costoAcquisto: null,
              costoUnita: null,
              costoAggiornatoIl: null,
              pesoUnitarioG: null,
              densitaGMl: null,
              aggiornatoIl: null,
              mancanze: ['allergeni', 'costo'],
              nutrientiMancanti: [],
            }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  schedaRifiutata = false;
  esaurito = false;
  altri = [];
  materie = [];
  ricette = [];
  preparazioni = [];
  scorte = [];
  stampe = 0;
  interno = INTERNO;
  ddtConPagine = [PAG];
});

/** F-270: menu «⋯» della riga del lotto. */
const apriMenuLotto = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Altre azioni per Mozzarella · lotto L123' }));
};
/** Da 1280 px: la barra con i filtri in linea e l'elenco come tabella. */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
const lottoInElenco = () =>
  screen.findByRole('link', { name: 'Scheda del lotto L123 di Mozzarella' });

describe('lotti e materie prime', () => {
  it('giacenza della sede con TMC, quantità e fornitore; segna esaurito', async () => {
    rispondi();
    await apriPagina(`/t/${T}/lotti`);
    expect((await lottoInElenco()).textContent).toContain('lotto L123');
    expect(
      screen.getByText(
        'da consumarsi preferibilmente entro il 15/10/2026 · 2,5 kg · Latteria Rossi · ricevuto il 02/10/2026',
      ),
    ).toBeDefined();
    // Collaudo M-04: la data (TMC) è già passata ⇒ etichetta di stato e spiegazione.
    expect(screen.getByText('TMC superato')).toBeDefined();
    expect(screen.getByText(/I lotti scaduti sono in fondo all’elenco/)).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    apriMenuLotto();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Segna esaurito il lotto L123 di Mozzarella' }),
    );
    expect(await screen.findByText('Nessun lotto in giacenza.')).toBeDefined();
    expect(await screen.findByText('Lotto L123 di Mozzarella segnato esaurito.')).toBeDefined();
    expect(corpi).toEqual([
      { k: `POST /sedi/${S}/lotti/${L1}/esaurito`, corpo: { esaurito: true } },
    ]);
  });

  it('sola lettura: niente comandi', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/lotti`);
    await lottoInElenco();
    apriMenuLotto();
    expect(
      await screen.findByRole('link', { name: 'Tracciabilità di Mozzarella · lotto L123' }),
    ).toBeDefined();
    expect(
      screen.getByRole('link', {
        name: 'Tracciabilità fino ai clienti di Mozzarella · lotto L123',
      }),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: /Segna esaurito/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Imposta un minimo' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Stampa l’etichetta/ })).toBeNull();
  });

  it('giacenza (F-270): tabella con gli scaduti in fondo, esauriti e ricerca dalla barra', async () => {
    schermoLargo();
    rispondi();
    altri = [{ ...lotto(), id: ALTRO, codice: 'L999', scadenza: '2099-01-31', tipoScadenza: null }];
    await apriPagina(`/t/${T}/lotti`);
    const tabella = await screen.findByRole('table', { name: 'Lotti' });
    const codici = () =>
      within(tabella)
        .getAllByRole('link', { name: /^Scheda del lotto/ })
        .map((l) => l.getAttribute('aria-label'));
    // Il TMC superato va dopo il lotto ancora valido, sotto la riga che lo spiega.
    expect(codici()).toEqual([
      'Scheda del lotto L999 di Mozzarella',
      'Scheda del lotto L123 di Mozzarella',
    ]);
    expect(within(tabella).getByText('TMC superato')).toBeDefined();
    expect(screen.getByText('1 scaduto')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    const cerca = screen.getByLabelText('Cerca materia, lotto o fornitore');
    fireEvent.change(cerca, { target: { value: 'rossi l999' } });
    expect(codici()).toEqual(['Scheda del lotto L999 di Mozzarella']);
    fireEvent.change(cerca, { target: { value: 'xyz' } });
    expect(await screen.findByText('Nessun lotto trovato.')).toBeDefined();
    fireEvent.change(cerca, { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostra anche gli esauriti' }));
    await waitFor(() => {
      expect(fetchFinto.mock.calls.map(([url]) => String(url))).toContain(
        `/api/v1/t/${T}/sedi/${S}/lotti`,
      );
    });
    // Le spiegazioni lunghe stanno nell'aiuto.
    expect(screen.queryByText(/I lotti ricevuti in questa sede/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Aiuto: Lotti in giacenza' }));
    expect(await screen.findByText(/I lotti ricevuti in questa sede/)).toBeDefined();
  });

  it('materie prime: nuova con fornitore abituale', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    expect(await screen.findByText('Nessuna materia prima.')).toBeDefined();
    // F-283: «Importa» ed «Esporta» nel menu della barra (sul telefono), con il pannello.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Importa' }));
    const importa = await screen.findByRole('dialog', { name: 'Importa le materie prime' });
    expect(
      decodeURIComponent(
        within(importa)
          .getByRole('link', { name: 'Scarica il modello vuoto' })
          .getAttribute('href') ?? '',
      ),
    ).toContain('Nome;Categoria;Unità;Fornitori;Durata in giorni');
    fireEvent.click(within(importa).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    // F-270: il modulo si apre dal pulsante, nel pannello laterale.
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova materia prima' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Mozzarella' } });
    fireEvent.change(screen.getByLabelText('Unità di misura (facoltativa, es. kg)'), {
      target: { value: 'kg' },
    });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Latteria Rossi' }));
    // F-412: tre tocchi rapidi ⇒ un solo invio.
    const aggiungi = screen.getByRole('button', { name: 'Aggiungi' });
    fireEvent.click(aggiungi);
    fireEvent.click(aggiungi);
    fireEvent.click(aggiungi);
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /materie-prime')?.corpo).toEqual({
        id: expect.any(String),
        nome: 'Mozzarella',
        categoria: null,
        unita: 'kg',
        fornitori: [FORN],
        durataGiorni: null,
      });
    });
    expect(await screen.findByRole('button', { name: 'Disattiva Mozzarella' })).toBeDefined();
    expect(corpi.filter((c) => c.k === 'POST /materie-prime')).toHaveLength(1);
    expect(screen.getByText('Mozzarella aggiunta.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('materie prime (F-297): «Cerca ingrediente» propone il nome e salva i valori nella scheda', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova materia prima' }));
    fireEvent.change(screen.getByLabelText('Cerca ingrediente'), {
      target: { value: 'mozarella' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    fireEvent.click(await screen.findByRole('button', { name: /Mozzarella.*Banca dati svizzera/ }));
    // Il nome si compila; i valori che saranno salvati sono elencati, con ciò che manca.
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Mozzarella');
    const riepilogo = within(screen.getByRole('dialog')).getByRole('status').textContent;
    expect(riepilogo).toContain('i valori medi di «Mozzarella» (Banca dati svizzera)');
    expect(riepilogo).toContain('Energia 1060 kJ · Energia 256 kcal · Grassi 19,5 g');
    expect(riepilogo).toContain('La banca dati non pubblica: Acidi grassi saturi (g)');
    expect(riepilogo).toContain('«tracce» (salvato 0)');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // Il nome proposto resta modificabile.
    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: 'Mozzarella fiordilatte' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PUT /materie-prime/${MP}/scheda`)?.corpo).toEqual({
        nutrienti: { energia_kj: 1060, energia_kcal: 256, grassi: 19.5, carboidrati: 0, sale: 0.4 },
        riferimentoNutrienti: '100g',
        baseNutrienti: 'dati_generali',
        fonteNutrienti:
          'Ufficio federale della sicurezza alimentare e di veterinaria (USAV), Banca dati svizzera dei valori nutritivi V 7.1 (01.07.2026), ID 82, https://naehrwertdaten.ch/it/',
      });
    });
    expect(corpi.find((c) => c.k === 'POST /materie-prime')?.corpo).toMatchObject({
      nome: 'Mozzarella fiordilatte',
    });
    expect(
      await screen.findByText(/aggiunta, con i valori nutrizionali salvati nella sua scheda/),
    ).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Dall'avviso e dalla riga si arriva alla scheda di quella materia prima.
    for (const nome of [
      'Controlla allergeni e valori di Mozzarella fiordilatte',
      'Allergeni e valori nutrizionali di Mozzarella fiordilatte',
    ])
      expect(
        decodeURIComponent(
          screen.getAllByRole('link', { name: nome })[0]?.getAttribute('href') ?? '',
        ),
      ).toContain('/impostazioni/schede-materie?cerca=Mozzarella');
    expect(router.state.location.pathname).toContain('/impostazioni/materie-prime');
  });

  it('materie prime (F-297): valori tolti o scheda non salvata', async () => {
    rispondi();
    schedaRifiutata = true;
    await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova materia prima' }));
    const cerca = screen.getByLabelText('Cerca ingrediente');
    fireEvent.change(cerca, { target: { value: 'mozarella' } });
    fireEvent.keyDown(cerca, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('button', { name: /Mozzarella.*Banca dati svizzera/ }));
    // Invio nella ricerca non crea la materia prima.
    expect(corpi).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    // La materia prima resta creata; l'avviso dice che i valori vanno inseriti dalla scheda.
    expect(
      await screen.findByText(/aggiunta, ma i valori nutrizionali non sono stati salvati/),
    ).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Disattiva Mozzarella' })).toBeDefined();
    // «Non usare questi valori»: si crea solo la materia prima.
    corpi = [];
    fireEvent.click(screen.getByRole('button', { name: 'Nuova materia prima' }));
    const ancora = screen.getByLabelText('Cerca ingrediente');
    fireEvent.change(ancora, { target: { value: 'mozarella' } });
    fireEvent.keyDown(ancora, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('button', { name: /Mozzarella.*Banca dati svizzera/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Non usare questi valori' }));
    expect(within(screen.getByRole('dialog')).queryByRole('status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    expect(await screen.findByText('Mozzarella aggiunta.')).toBeDefined();
    expect(corpi.map((c) => c.k)).toEqual(['POST /materie-prime']);
  });

  it('materie prime (F-270): tabella con i fornitori, ricerca, durata nel pannello', async () => {
    schermoLargo();
    rispondi();
    const base = { categoria: 'Latticini', unita: 'kg', attiva: true, durataGiorni: 7 };
    materie = [
      { ...base, id: MP, nome: 'Mozzarella', fornitori: [FORN] },
      { ...base, id: ALTRO, nome: 'Farina', categoria: null, fornitori: [], durataGiorni: null },
    ];
    const { router } = await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    const tabella = await screen.findByRole('table', { name: 'Materie prime' });
    expect(await within(tabella).findByText('Latteria Rossi')).toBeDefined();
    expect(within(tabella).getByText('7 giorni')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Cerca nome o categoria'), {
      target: { value: 'latt' },
    });
    expect(within(tabella).getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('1 materia prima')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ cerca: 'latt' });
    });
    fireEvent.click(
      within(tabella).getByRole('button', { name: 'Modifica la durata di Mozzarella' }),
    );
    const modulo = await screen.findByRole('form', { name: 'Modifica la durata di Mozzarella' });
    const campo = within(modulo).getByLabelText('Durata in giorni di Mozzarella');
    fireEvent.change(campo, { target: { value: '0' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva la durata' }));
    expect(await within(modulo).findByText(/numero intero di giorni/)).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(campo, { target: { value: '5' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva la durata' }));
    expect(await screen.findByText('Durata di Mozzarella salvata.')).toBeDefined();
    expect(corpi).toEqual([{ k: `PATCH /materie-prime/${MP}`, corpo: { durataGiorni: 5 } }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('materie prime: senza anagrafica (Dipendente) niente modulo e nessuna richiesta dei fornitori', async () => {
    rispondi('scrittura', 'nessuno');
    materie = [
      {
        id: MP,
        nome: 'Mozzarella',
        categoria: null,
        unita: 'kg',
        fornitori: [],
        attiva: true,
        durataGiorni: null,
      },
    ];
    await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    expect(await screen.findByText('Mozzarella')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuova materia prima' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Modifica|Disattiva)/ })).toBeNull();
    // issue #186: la richiesta darebbe 403 (errore in console a ogni apertura).
    expect(
      fetchFinto.mock.calls.map(([url]) => String(url)).filter((u) => u.includes('/fornitori')),
    ).toEqual([]);
  });

  it('archivio DDT (F-140): elenco con le pagine e ricerca per numero', async () => {
    rispondi('lettura');
    schermoLargo();
    const { router } = await apriPagina(`/t/${T}/ddt`);
    const tabella = await screen.findByRole('table', { name: 'Archivio DDT' });
    expect(
      within(tabella).getByRole('button', { name: 'Apri il DDT DDT 145 del 01/10/2026' }),
    ).toBeDefined();
    expect(within(tabella).getAllByRole('row')).toHaveLength(3);
    await waitFor(() => {
      expect(screen.getAllByRole('img', { name: /Pagina 1 del DDT/ })[0]?.getAttribute('src')).toBe(
        'http://storage.test/ddt.jpg',
      );
    });
    fireEvent.change(screen.getByLabelText('Cerca numero del DDT'), { target: { value: '145' } });
    await waitFor(() => {
      expect(screen.queryByText('DDT 9')).toBeNull();
    });
    expect(screen.getByText('1 documento')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ cerca: '145' });
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // F-270: la riga apre la prima pagina nel visualizzatore.
    fireEvent.click(within(tabella).getByText('Latteria Rossi'));
    expect(await screen.findByRole('dialog', { name: 'Pagina 1 del DDT DDT 145' })).toBeDefined();
  });

  it('archivio DDT (F-270): sul telefono le altre pagine stanno nel menu della riga', async () => {
    rispondi('lettura');
    ddtConPagine = [PAG, ALTRO];
    await apriPagina(`/t/${T}/ddt`);
    expect(await screen.findByText('DDT DDT 145 del 01/10/2026')).toBeDefined();
    expect(screen.getAllByText('Latteria Rossi · 2 pagine')).toHaveLength(2);
    fireEvent.click(
      screen.getByRole('button', { name: 'Altre azioni per DDT DDT 145 del 01/10/2026' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Pagina 2 del DDT DDT 145' }));
    expect(await screen.findByRole('dialog', { name: 'Pagina 2 del DDT DDT 145' })).toBeDefined();
  });

  // La pagina delle ricette (F-142, F-300) si prova in `pagine/ricette/ricette.test.tsx`.

  it('preparazioni (F-142): dalla ricetta si sceglie il lotto e si ottiene il lotto interno', async () => {
    rispondi();
    ricette = [{ id: RIC, nome: 'Pizza margherita', note: null, attiva: true }];
    await apriPagina(`/t/${T}/preparazioni`);
    expect(await screen.findByText('Nessuna preparazione registrata.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova preparazione' }));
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
    const registra = screen.getByRole('button', { name: 'Registra la preparazione' });
    // F-270: senza lotti usati il campo lo dice e non parte nulla.
    fireEvent.change(screen.getByLabelText('Ingrediente 1'), { target: { value: '' } });
    fireEvent.click(registra);
    expect(await screen.findByText(/^Scegli almeno un lotto usato/)).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(screen.getByLabelText('Ingrediente 1'), { target: { value: `l:${L1}` } });
    fireEvent.click(registra);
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
    // Il pannello si chiude e la preparazione è nell'elenco: la riga porta alla tracciabilità.
    expect(screen.queryByRole('dialog')).toBeNull();
    const riga = await screen.findByRole('link', {
      name: 'Tracciabilità di Pizza margherita · lotto 20261002-1',
    });
    expect(riga.getAttribute('href')).toBe(`/t/${T}/tracciabilita?preparazione=${PREP}`);
    expect(riga.textContent).toContain('1 ingrediente');
  });

  it('preparazioni (F-270): tabella su desktop, ricerca e sola lettura senza «Nuova …»', async () => {
    schermoLargo();
    rispondi('lettura');
    const base = {
      sedeId: S,
      ricetta: null,
      quantita: null,
      unita: null,
      note: null,
      operatore: 'Ahmed',
      numeroIngredienti: 2,
      preparataIl: '2026-10-02T10:00:00.000Z',
    };
    preparazioni = [
      { ...base, id: PREP, nome: 'Ragù', lottoInterno: '20261002-1' },
      { ...base, id: RIC, nome: 'Brodo', lottoInterno: '20261002-2' },
    ];
    const { router } = await apriPagina(`/t/${T}/preparazioni`);
    const tabella = await screen.findByRole('table', { name: 'Preparazioni' });
    expect(within(tabella).getAllByRole('row')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Nuova preparazione' })).toBeNull();
    // Senza accenti e maiuscole; la ricerca resta nell'URL.
    fireEvent.change(screen.getByLabelText('Cerca nome, lotto o operatore'), {
      target: { value: 'ragu' },
    });
    expect(within(tabella).getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('1 preparazione')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ cerca: 'ragu' });
    });
    fireEvent.click(within(tabella).getByText('Ragù'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tracciabilità e richiamo' }),
    ).toBeDefined();
  });

  it('tracciabilità (F-143): ricerca del lotto, catena a valle, CSV e NC proposta', async () => {
    rispondi();
    await apriPagina(`/t/${T}/tracciabilita`);
    fireEvent.change(await screen.findByLabelText('Codice del lotto, lotto interno o nome'), {
      target: { value: 'L12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cerca' }));
    // F-286: una sola voce trovata si apre subito, con la scheda e le due colonne.
    const testata = await screen.findByTestId('testata-lotto');
    expect(within(testata).getByRole('heading', { name: 'Mozzarella · lotto L123' })).toBeDefined();
    expect(within(testata).getByText('preparazione a valle')).toBeDefined();
    // F-405: anche i lotti di produzione a valle, a ogni livello, e i clienti raggiunti.
    expect(within(testata).getByText('lotti di produzione a valle')).toBeDefined();
    expect(within(testata).getByText('cliente raggiunto')).toBeDefined();
    const valle = screen.getByRole('region', { name: 'A valle: dove è finito' });
    const pizza = within(valle).getByRole('link', {
      name: /^Pizza margherita · lotto 20261002-1/,
    });
    expect(pizza.getAttribute('href')).toBe(`/t/${T}/tracciabilita?preparazione=${PREP}`);
    expect(pizza.textContent).toContain('livello 1');
    const crostata = within(valle).getByRole('link', {
      name: /^Crostata · lotto di produzione CROST-01/,
    });
    expect(crostata.getAttribute('href')).toBe(
      `/t/${T}/tracciabilita/clienti?cerca=CROST-01&produzione=${CROSTATA}`,
    );
    expect(crostata.textContent).toContain('livello 2');
    expect(screen.getByRole('region', { name: 'A monte: da dove viene' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'A valle' }));
    expect(screen.queryByRole('region', { name: 'A monte: da dove viene' })).toBeNull();
    // F-270: la ricerca resta in testa con il suo testo; sul telefono le azioni nel menu.
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('L12');
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    // F-237: il CSV si apre nel visualizzatore.
    expect(screen.getByRole('button', { name: 'Scarica CSV' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Fino ai clienti' }).getAttribute('href')).toBe(
      `/t/${T}/tracciabilita/clienti?cerca=L123&lotto=${L1}`,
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

  it('tracciabilità (F-405): il codice di un lotto di produzione si trova e porta ai clienti', async () => {
    rispondi();
    await apriPagina(`/t/${T}/tracciabilita?cerca=CROST`);
    const voce = await screen.findByRole('link', { name: /^Crostata · lotto CROST-01/ });
    expect(voce.getAttribute('href')).toBe(
      `/t/${T}/tracciabilita/clienti?cerca=CROST-01&produzione=${CROSTATA}`,
    );
    expect(screen.queryByText('Nessun lotto o preparazione trovato.')).toBeNull();
  });

  it('scorta minima (F-241): sotto scorta con giacenza e minimo, modifica e rimozione', async () => {
    rispondi();
    materie = [
      {
        id: MP,
        nome: 'Mozzarella',
        categoria: null,
        unita: 'kg',
        fornitori: [],
        attiva: true,
        durataGiorni: null,
      },
    ];
    // ESEMPIO – valore dimostrativo: il minimo lo decide l'azienda.
    scorte = [scorta(5)];
    await apriPagina(`/t/${T}/lotti`);
    expect(await screen.findByText('Sotto scorta')).toBeDefined();
    expect(screen.getByText('Giacenza 2,5 kg · minimo 5 kg')).toBeDefined();
    expect(
      screen.getByText('1 lotto con un’altra unità o senza quantità non è conteggiato.'),
    ).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Modifica il minimo di Mozzarella' }));
    const modulo = await screen.findByRole('form', { name: 'Modifica il minimo di Mozzarella' });
    fireEvent.change(within(modulo).getByLabelText('Minimo'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva il minimo' }));
    expect(await screen.findByText(/indica un minimo maggiore di zero/)).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(within(modulo).getByLabelText('Minimo'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva il minimo' }));
    // F-270: di solito si vedono solo le materie sotto scorta.
    expect(await screen.findByText('Nessuna materia prima sotto scorta.')).toBeDefined();
    expect(screen.getByText('Minimo salvato.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi.find((c) => c.k === `PUT /sedi/${S}/scorte-minime/${MP}`)?.corpo).toEqual({
      minimo: 2,
      unita: 'kg',
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mostra solo le materie sotto scorta' }));
    expect(await screen.findByText('Non sotto scorta')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Togli il minimo di Mozzarella' }));
    expect(
      await screen.findByText('Nessuna scorta minima impostata in questa sede.'),
    ).toBeDefined();
  });

  it('scorta minima (F-250): dal cruscotto si apre con il filtro «sotto scorta» attivo', async () => {
    rispondi();
    scorte = [scorta(5)];
    await apriPagina(`/t/${T}/lotti#sotto-scorta`);
    const filtro = await screen.findByRole('checkbox', {
      name: 'Mostra solo le materie sotto scorta',
    });
    expect((filtro as HTMLInputElement).checked).toBe(true);
    // L'ancora del collegamento è il riquadro delle scorte.
    expect(document.getElementById('sotto-scorta')?.contains(filtro)).toBe(true);
    expect(await screen.findByText('Giacenza 2,5 kg · minimo 5 kg')).toBeDefined();
  });

  it('materie prime (F-241): durata alla creazione e modifica (vuota = nessuna)', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/materie-prime`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova materia prima' }));
    fireEvent.change(await screen.findByLabelText('Nome'), { target: { value: 'Mozzarella' } });
    // ESEMPIO – valore dimostrativo: la durata la decide l'azienda.
    fireEvent.change(screen.getByLabelText('Durata in giorni (facoltativa)'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /materie-prime')?.corpo).toMatchObject({
        durataGiorni: 5,
      });
    });
    expect(await screen.findByText('durata 5 giorni')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Modifica la durata di Mozzarella' }));
    fireEvent.change(screen.getByLabelText('Durata in giorni di Mozzarella'), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la durata' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /materie-prime/${MP}`)?.corpo).toEqual({
        durataGiorni: null,
      });
    });
    await waitFor(() => {
      expect(screen.queryByText('durata 5 giorni')).toBeNull();
    });
  });

  it('ricevimento (F-241): scadenza proposta da oggi + durata, modificabile', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:00:00.000Z'));
    rispondi();
    const OV = 'c1c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    const base = { categoria: null, unita: 'kg', fornitori: [], attiva: true };
    materie = [
      { ...base, id: MP, nome: 'Mozzarella', durataGiorni: 5 },
      { ...base, id: OV, nome: 'Sale', durataGiorni: null },
    ];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LottiRicevimento tenantId={T} sedeId={S} registrazioneId={L1} />
      </QueryClientProvider>,
    );
    const materia = await screen.findByLabelText('Materia prima');
    await screen.findByRole('option', { name: 'Mozzarella' });
    const scadenza = () =>
      (screen.getByLabelText('Scadenza (facoltativa)') as HTMLInputElement).value;
    fireEvent.change(materia, { target: { value: MP } });
    expect(scadenza()).toBe('2026-12-17');
    expect(screen.getByRole('status').textContent).toContain('(5 giorni)');
    // Senza durata nessuna proposta; la scadenza proposta prima si toglie.
    fireEvent.change(materia, { target: { value: OV } });
    expect(scadenza()).toBe('');
    expect(screen.queryByRole('status')).toBeNull();
    // Una scadenza scritta a mano non viene sostituita.
    fireEvent.change(screen.getByLabelText('Scadenza (facoltativa)'), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(materia, { target: { value: MP } });
    expect(scadenza()).toBe('2026-12-20');
    expect(screen.queryByText(/già passata/)).toBeNull();
    // Collaudo M-04: scadenza già passata ⇒ avviso prima del salvataggio (oggi vale ancora).
    fireEvent.change(screen.getByLabelText('Scadenza (facoltativa)'), {
      target: { value: '2026-12-12' },
    });
    expect(screen.queryByText(/già passata/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Scadenza (facoltativa)'), {
      target: { value: '2026-12-11' },
    });
    expect(screen.getByText(/questa scadenza è già passata/)).toBeDefined();
    vi.useRealTimers();
  });

  it('etichetta del lotto (F-242): dall’elenco con anteprima, registra e stampa; poi ristampa', async () => {
    // Lotto senza codice interno: l'etichetta riporta «Lotto» con il codice del fornitore.
    interno = null;
    rispondi();
    const stampa = vi.fn();
    vi.stubGlobal('print', stampa);
    await apriPagina(`/t/${T}/lotti`);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Stampa l’etichetta del lotto L123 di Mozzarella',
      }),
    );
    // F-270: il modulo di stampa è nel pannello laterale.
    expect(screen.getByRole('dialog', { name: 'Etichetta del lotto' })).toBeDefined();
    const anteprima = await screen.findByRole('region', { name: 'Anteprima dell’etichetta' });
    // Mai «Lotto interno» con il codice del fornitore (issue #186).
    expect(anteprima.textContent).toContain('Lotto: L123');
    expect(anteprima.textContent).not.toContain('Lotto interno');
    expect(anteprima.textContent).toContain('Fornitore: Latteria Rossi');
    expect(anteprima.textContent).toContain('TMC: 15/10/2026');
    expect(screen.getAllByRole('img', { name: 'QR del lotto L123' })[0]?.getAttribute('src')).toBe(
      QR,
    );
    fireEvent.change(screen.getByLabelText('Numero di etichette'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registra e stampa' }));
    expect(await screen.findByText('Da 1 a 100 etichette.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Numero di etichette'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registra e stampa' }));
    expect(await screen.findByText('Stampa registrata (2 etichette).')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => {
      expect(stampa).toHaveBeenCalledTimes(1);
    });
    expect(corpi).toEqual([
      { k: `POST /sedi/${S}/lotti/${L1}/etichetta`, corpo: { copie: 2, formatoId: null } },
    ]);
    // Foglio da stampare (A4 a due colonne senza formato aziendale): due etichette.
    const foglio = document.querySelector('[data-foglio-etichette]');
    expect(foglio?.children.length).toBe(2);
    expect(foglio?.textContent).toContain('Lotto: L123');
    fireEvent.click(screen.getByRole('button', { name: 'Stampa di nuovo' }));
    expect(await screen.findByText('Ristampa registrata (2 etichette).')).toBeDefined();
    await waitFor(() => {
      expect(stampa).toHaveBeenCalledTimes(2);
    });
  });

  it('scheda del lotto (F-242): dati, QR, stampe e collegamenti; stampa dalla scheda', async () => {
    rispondi();
    stampe = 1;
    vi.stubGlobal('print', vi.fn());
    await apriPagina(`/t/${T}/lotti/${S}/${L1}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: `Lotto ${INTERNO}` }),
    ).toBeDefined();
    // Lotto interno (F-240) e lotto del fornitore, ognuno al suo posto (issue #186).
    const dato = (etichetta: string) => screen.getByText(etichetta).nextElementSibling?.textContent;
    expect(dato('Lotto interno')).toBe(INTERNO);
    expect(dato('Lotto del fornitore')).toBe('L123');
    expect(screen.getByText('Latteria Rossi')).toBeDefined();
    expect(screen.getByText('Da consumarsi preferibilmente entro (TMC)')).toBeDefined();
    expect(screen.getByText('15/10/2026')).toBeDefined();
    expect(screen.getByText('in giacenza')).toBeDefined();
    expect(
      screen.getByText(/Etichetta stampata 1 volta, l’ultima il 03\/10\/2026, 11:30/),
    ).toBeDefined();
    expect(
      screen.getByRole('img', { name: 'QR del lotto: inquadralo per aprire questa scheda' }),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Tracciabilità del lotto' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Stampa etichetta' }));
    const anteprima = await screen.findByRole('region', { name: 'Anteprima dell’etichetta' });
    expect(anteprima.textContent).toContain(`Lotto interno: ${INTERNO}`);
    expect(anteprima.textContent).toContain('Lotto del fornitore: L123');
    // F-270: la stampa si prepara nel pannello; registrata, il pannello si chiude.
    expect(screen.getByRole('dialog', { name: 'Etichetta del lotto' })).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Registra e stampa' }));
    expect(await screen.findByText('Ristampa registrata (1 etichetta).')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('[data-foglio-etichette]')?.textContent).toContain(
      `Lotto interno: ${INTERNO}`,
    );
  });

  it('scheda del lotto (F-242): non trovato o senza accesso, e sola lettura senza stampa', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/lotti/${S}/${L1}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: `Lotto ${INTERNO}` }),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Stampa etichetta' })).toBeNull();
    cleanup();
    await apriPagina(`/t/${T}/lotti/${S}/${ALTRO}`);
    expect(
      await screen.findByText(
        'Lotto non trovato: non esiste oppure non hai accesso a questa azienda o a questa sede.',
      ),
    ).toBeDefined();
  });
});
