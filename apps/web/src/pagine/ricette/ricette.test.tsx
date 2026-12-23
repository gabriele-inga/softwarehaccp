/** Ricette e prodotti (F-142, F-300): creazione, composizione con semilavorati, errori. */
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
const MP = 'c0c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const CREMA = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const TORTA = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Giulia',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Pasticceria',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
};
const contestoDi = (livello: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: '*',
  permessi: Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione: false }])),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
const sede = {
  id: S,
  nome: 'Laboratorio',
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
const ricetta = (id: string, nome: string, tipo: string) => ({
  id,
  nome,
  ingredienti: [],
  note: null,
  attiva: true,
  tipo,
  resaPercentuale: null,
  pesoPorzioneG: null,
  porzioniPerRicetta: null,
});

const valori = (v: Record<string, number>, completo = true) =>
  Object.fromEntries(
    [
      'energia_kj',
      'energia_kcal',
      'grassi',
      'grassi_saturi',
      'grassi_monoinsaturi',
      'grassi_polinsaturi',
      'carboidrati',
      'zuccheri',
      'polioli',
      'amido',
      'fibre',
      'proteine',
      'sale',
    ].map((c) => [c, { valore: v[c] ?? 0, completo: c === 'sale' ? completo : true }]),
  );
const nutrizione = {
  pesoIngredientiG: 1000,
  pesoFinaleG: 900,
  per100g: valori({ proteine: 3.456, energia_kj: 1127.5, sale: 0.0123 }, false),
  energiaIngredienti: { kj: 1100, kcal: 260, completo: true },
  pesoPorzioneG: null,
  perPorzione: null,
  avvisi: [{ tipo: 'nutrienti_mancanti', nome: 'Latte', nutrienti: ['sale'] }],
};

const allergeni = {
  contiene: ['uova', 'latte'],
  tracce: ['soia'],
  nonIndicati: ['Vaniglia'],
  completo: false,
  ingredienti: [
    { nome: 'Latte', via: ['Crema base'], allergeni: ['latte'], tracce: [] },
    { nome: 'Zucchero', via: [], allergeni: [], tracce: [] },
  ],
};

let corpi: { k: string; corpo: unknown }[] = [];
let ricette: ReturnType<typeof ricetta>[] = [];
let erroreComposizione: object | null = null;
let livello = 'scrittura';

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const dettaglio = (id: string) => ({
      ...(ricette.find((r) => r.id === id) ?? ricetta(id, '?', 'prodotto')),
      composizione: [],
      usataIn: [],
    });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contestoDi(livello)),
      'GET /allergeni/matrice': () =>
        json({
          righe: ricette.map((r) => ({
            ricettaId: r.id,
            nome: r.nome,
            tipo: r.tipo,
            contiene: ['latte'],
            tracce: ['soia'],
            completo: r.id !== TORTA,
          })),
        }),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /materie-prime': () =>
        json({
          materie: [
            { id: MP, nome: 'Latte', categoria: null, unita: 'l', fornitori: [], attiva: true },
          ],
        }),
      'GET /ricette?tutte=true': () => json({ ricette }),
      'POST /ricette': () => {
        const c = corpi.at(-1)?.corpo as { nome: string; tipo: string };
        if (ricette.some((x) => x.nome.toLowerCase() === c.nome.trim().toLowerCase()))
          return json(
            { errore: { codice: 'NOME_DUPLICATO', messaggio: 'Esiste già una ricetta' } },
            409,
          );
        const r = ricetta(CREMA, c.nome, c.tipo);
        ricette = [...ricette, r];
        return json(r, 201);
      },
      [`GET /ricette/${CREMA}`]: () => json(dettaglio(CREMA)),
      [`GET /ricette/${TORTA}`]: () => json(dettaglio(TORTA)),
      [`GET /ricette/${CREMA}/nutrizione`]: () => json(nutrizione),
      [`GET /ricette/${CREMA}/allergeni`]: () => json(allergeni),
      [`GET /ricette/${TORTA}/allergeni`]: () => json(allergeni),
      [`GET /ricette/${TORTA}/nutrizione`]: () => json(nutrizione),
      [`PATCH /ricette/${CREMA}`]: () => {
        const c = corpi.at(-1)?.corpo as { attiva?: boolean };
        ricette = ricette.map((r) => (r.id === CREMA ? { ...r, ...c } : r));
        return json(ricette.find((r) => r.id === CREMA));
      },
      [`PUT /ricette/${CREMA}/composizione`]: () =>
        erroreComposizione ? json(erroreComposizione, 422) : json(dettaglio(CREMA)),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  corpi = [];
  ricette = [];
  erroreComposizione = null;
  livello = 'scrittura';
});

describe('ricette (F-300)', () => {
  it('nuovo semilavorato, composizione con quantità e unità, resa', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    expect(await screen.findByText('Nessuna ricetta.')).toBeDefined();
    // F-270: nessun modulo aperto in pagina, si apre da «Nuova ricetta».
    expect(screen.queryByLabelText('Nome della ricetta')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova ricetta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la ricetta' }));
    expect(screen.getByText('Scrivi il nome della ricetta.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nome della ricetta'), { target: { value: 'Crema' } });
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'semilavorato' } });
    // F-412: tre tocchi rapidi ⇒ un solo invio, poi si apre la ricetta.
    const aggiungi = screen.getByRole('button', { name: 'Aggiungi la ricetta' });
    fireEvent.click(aggiungi);
    fireEvent.click(aggiungi);
    fireEvent.click(aggiungi);
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /ricette')?.corpo).toEqual({
        id: expect.any(String),
        nome: 'Crema',
        tipo: 'semilavorato',
      });
    });
    // L'editor si apre sulla ricetta appena creata.
    fireEvent.click(await screen.findByRole('button', { name: 'Aggiungi un ingrediente' }));
    expect(corpi.filter((c) => c.k === 'POST /ricette')).toHaveLength(1);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // Riga incompleta: non si invia.
    fireEvent.click(screen.getByRole('button', { name: 'Salva la ricetta' }));
    expect(
      await screen.findByText(
        'Completa ogni ingrediente: cosa, quantità maggiore di zero e unità.',
      ),
    ).toBeDefined();
    await screen.findByRole('option', { name: 'Latte' });
    fireEvent.change(screen.getByLabelText('Ingrediente 1'), { target: { value: `m:${MP}` } });
    fireEvent.change(screen.getByLabelText('Quantità 1'), { target: { value: '0,5' } });
    fireEvent.change(screen.getByLabelText('Unità 1'), { target: { value: 'l' } });
    fireEvent.change(screen.getByLabelText('Resa dopo la cottura (%)'), {
      target: { value: '90' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la ricetta' }));
    expect(await screen.findByText('Ricetta salvata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi.find((c) => c.k === `PATCH /ricette/${CREMA}`)?.corpo).toEqual({
      resaPercentuale: 90,
      pesoPorzioneG: null,
      porzioniPerRicetta: null,
    });
    expect(corpi.find((c) => c.k === `PUT /ricette/${CREMA}/composizione`)?.corpo).toEqual({
      righe: [{ materiaPrimaId: MP, quantita: 0.5, unita: 'l' }],
    });
  });

  it('F-411: nome già usato, il messaggio sta accanto al campo e sparisce scrivendo', async () => {
    ricette = [ricetta(TORTA, 'Torta', 'prodotto')];
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova ricetta' }));
    const campo = screen.getByLabelText('Nome della ricetta');
    fireEvent.change(campo, { target: { value: 'TORTA ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la ricetta' }));
    const messaggio = await screen.findByText('Esiste già una ricetta con questo nome.');
    expect(messaggio.closest('[role="alert"]')).toBeNull();
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(campo, { target: { value: 'Torta di mele' } });
    expect(screen.queryByText('Esiste già una ricetta con questo nome.')).toBeNull();
  });

  it('un semilavorato che finirebbe dentro sé stesso: messaggio con il percorso', async () => {
    ricette = [ricetta(CREMA, 'Crema', 'semilavorato'), ricetta(TORTA, 'Torta', 'semilavorato')];
    erroreComposizione = {
      errore: {
        codice: 'CICLO_RICETTA',
        messaggio: 'ciclo',
        dettagli: { percorso: [CREMA, TORTA, CREMA] },
      },
    };
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica Crema' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aggiungi un ingrediente' }));
    await screen.findByRole('option', { name: 'Torta' });
    fireEvent.change(screen.getByLabelText('Ingrediente 1'), { target: { value: `r:${TORTA}` } });
    fireEvent.change(screen.getByLabelText('Quantità 1'), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la ricetta' }));
    expect(
      await screen.findByText(
        'Non si può: la ricetta finirebbe dentro sé stessa (Crema → Torta → Crema).',
      ),
    ).toBeDefined();
    // La crema non compare tra i semilavorati di sé stessa.
    expect(screen.queryByRole('option', { name: 'Crema' })).toBeNull();
  });

  it('valori nutrizionali calcolati: arrotondati, incompleti segnati, avvisi', async () => {
    ricette = [ricetta(CREMA, 'Crema', 'semilavorato')];
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica Crema' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Nutrizione' }));
    const tabella = await screen.findByRole('table');
    expect(within(tabella).getByRole('row', { name: /Proteine \(g\) 3,5$/ })).toBeDefined();
    expect(within(tabella).getByRole('row', { name: /Energia \(kJ\) 1128$/ })).toBeDefined();
    expect(within(tabella).getByRole('row', { name: /Sale \(g\) < 0,01\*$/ })).toBeDefined();
    expect(screen.getByText('Latte: mancano sale.')).toBeDefined();
    expect(screen.getByText('Peso finale: 900 g')).toBeDefined();
  });

  it('allergeni propagati: contiene in grassetto, tracce, dati incompleti', async () => {
    ricette = [ricetta(CREMA, 'Crema', 'semilavorato')];
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica Crema' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Allergeni' }));
    const pannello = await screen.findByRole('region', { name: 'Allergeni' });
    expect(within(pannello).getByText('Uova').tagName).toBe('STRONG');
    // «Latte» due volte: tra gli allergeni presenti e come ingrediente evidenziato.
    expect(
      within(pannello)
        .getAllByText('Latte')
        .map((e) => e.tagName),
    ).toEqual(['STRONG', 'STRONG']);
    expect(within(pannello).getByText('Può contenere tracce di: Soia')).toBeDefined();
    expect(
      within(pannello).getByText(
        'Dati incompleti: allergeni non indicati per Vaniglia. Completa le schede delle materie prime.',
      ),
    ).toBeDefined();
    expect(within(pannello).getByText(/nel semilavorato Crema base/)).toBeDefined();
  });

  it('F-270: elenco con allergeni in breve, filtri, pagine della ricetta e disattivazione', async () => {
    ricette = [ricetta(CREMA, 'Crema', 'semilavorato'), ricetta(TORTA, 'Torta', 'prodotto')];
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    const elenco = await screen.findByRole('list', { name: 'Ricette e prodotti' });
    await within(elenco).findAllByText('Tracce: Soia');
    expect(within(elenco).getAllByText('Latte')).toHaveLength(2);
    expect(within(elenco).getAllByText('Dati incompleti')).toHaveLength(1);
    expect(screen.getByText('2 ricette')).toBeDefined();
    // Un prodotto ha l'etichetta in vista; le altre pagine e «Disattiva» sono nel menu.
    expect(
      within(elenco)
        .getByRole('link', { name: 'Etichetta del prodotto: Torta' })
        .getAttribute('href'),
    ).toBe(`/t/${T}/impostazioni/ricette/${TORTA}/etichetta`);
    expect(screen.queryByRole('button', { name: 'Disattiva Crema' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni per Crema' }));
    expect(
      screen.getByRole('link', { name: /^Etichetta interna .*: Crema$/ }).getAttribute('href'),
    ).toBe(`/t/${T}/impostazioni/ricette/${CREMA}/etichetta-interna`);
    fireEvent.click(screen.getByRole('button', { name: 'Disattiva Crema' }));
    expect(await screen.findByText('«Crema» disattivata.')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Stato'), { target: { value: 'disattivate' } });
    expect(await screen.findByText('1 ricetta')).toBeDefined();
    expect(screen.queryByText('Torta')).toBeNull();
    fireEvent.change(screen.getByLabelText('Cerca una ricetta'), { target: { value: 'zzz' } });
    expect(await screen.findByText('Nessuna ricetta con questi filtri.')).toBeDefined();
  });

  it('F-270: chiudere con ingredienti non salvati chiede conferma nel pannello', async () => {
    ricette = [ricetta(CREMA, 'Crema', 'semilavorato')];
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica Crema' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aggiungi un ingrediente' }));
    // Allergeni e nutrienti sono calcolati sulla ricetta salvata: con modifiche lo si dice.
    fireEvent.click(screen.getByRole('button', { name: 'Allergeni' }));
    expect(screen.getByText(/Calcolati sulla ricetta salvata/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.getByText('Chiudere senza salvare?')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi senza salvare' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi).toEqual([]);
  });

  it('F-270: in sola lettura niente «Nuova ricetta», importazione o modifica', async () => {
    livello = 'lettura';
    ricette = [ricetta(TORTA, 'Torta', 'prodotto')];
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette`);
    expect(await screen.findByText('Torta')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuova ricetta' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica Torta' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Schede di tutti i prodotti (PDF)' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Importa' })).toBeNull();
  });
});
