/** Etichetta del prodotto (F-304): dati vuoti, anteprima con allergeni, salvataggio, stampa. */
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
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: '*',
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
const PANE = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FARINA = 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const dettaglio = {
  id: PANE,
  nome: 'Pane',
  ingredienti: [],
  note: null,
  attiva: true,
  tipo: 'prodotto',
  resaPercentuale: null,
  pesoPorzioneG: null,
  porzioniPerRicetta: null,
  composizione: [],
  usataIn: [],
};
const vuoti = {
  denominazione: null,
  quantitaNetta: null,
  unitaQuantita: null,
  tipoData: null,
  giorniDurata: null,
  conservazione: null,
  istruzioniUso: null,
  operatore: null,
  origine: null,
  quid: [],
  mostraNutrizione: true,
  mostraTracce: false,
  stabilimento: null,
  stabilimentoOmesso: false,
  marchioPaese: null,
  marchioNumero: null,
  nutrizionePer: '100g',
  densitaGMl: null,
  importatoreUk: null,
  paeseProduzione: null,
  origineIngredienti: null,
  contaminazioni: null,
};
const TOKEN = 'ab'.repeat(32);
let pubblicaFinta: { token: string; dal: string } | null = null;
let salvataFinta = false;
let vuotaFinta = false;
const etichetta = (lotto: string | null, formato = 'completo', mercato = 'ue', lingua = 'it') => ({
  ricettaId: PANE,
  dati: vuoti,
  salvata: salvataFinta,
  pubblica: pubblicaFinta,
  righe: [{ id: FARINA, nome: 'Farina di frumento', tipo: 'materia' }],
  proposte: { stabilimenti: ['Via Roma 1, 37100 Verona (VR)'], riconoscimenti: ['X 0000'] },
  anteprima: {
    formato,
    mercato,
    lingua,
    intestazioni: {
      ingredienti: 'Ingredienti:',
      nutrizione: 'Dichiarazione nutrizionale per 100 g',
    },
    contiene: null,
    prezzo: null,
    codice: null,
    denominazione: 'Pane',
    ingredienti: [
      { testo: 'Farina di ', evidenza: false },
      { testo: 'frumento', evidenza: true },
      { testo: ', Acqua, Sale', evidenza: false },
    ],
    tracce: null,
    quantitaNetta: null,
    data: null,
    lotto,
    conservazione: null,
    istruzioniUso: null,
    operatore: null,
    stabilimento: 'Via Roma 1, Verona',
    marchio: { paese: 'IT', numero: 'X 0000' },
    origine: null,
    importatore: mercato === 'uk' ? { voce: 'Imported by:', testo: 'Esempio Ltd' } : null,
    produzione: mercato === 'ch' ? { voce: 'Paese di produzione:', testo: 'Italia' } : null,
    origineIngredienti: null,
    nutrizione: null,
    ...(vuotaFinta
      ? { denominazione: null, ingredienti: [], stabilimento: null, marchio: null }
      : {}),
    mancanze: ['denominazione', 'quantita_netta', 'data', 'operatore'],
  },
});
// F-307: formati di stampa dell'azienda (ESEMPIO – valori dimostrativi): solo il primo ha posti
// abbastanza grandi per il formato completo (105 × 148 mm).
const FOGLIO = 'aa0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const formatoStampa = (id: string, nome: string, l: number, a: number, colonne: number) => ({
  id,
  nome,
  tipo: 'foglio',
  paginaLarghezzaMm: 210,
  paginaAltezzaMm: 297,
  etichettaLarghezzaMm: l,
  etichettaAltezzaMm: a,
  colonne,
  righe: 2,
  margineAltoMm: 0,
  margineSinistroMm: 0,
  spazioColonneMm: 0,
  spazioRigheMm: 0,
  attivo: true,
});
const formatiStampa = [
  formatoStampa(FOGLIO, 'A4 4 etichette', 105, 148.5, 2),
  formatoStampa('ba0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'A4 piccole', 70, 37, 3),
];
const STAMPA = 'ca0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const EXPORT = 'da0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const esportazione = {
  id: EXPORT,
  tipo: 'etichetta_prodotto',
  sedeId: null,
  stato: 'completato',
  creatoIl: '2026-12-11T09:00:00.000Z',
  completatoIl: '2026-12-11T09:00:05.000Z',
  scadeIl: null,
  impronta: 'x',
  url: 'https://file.example/etichette.pdf',
  dal: null,
  al: null,
  versione: null,
};
const stampaFinta = (id: string, copie: number, ristampaDi: string | null) => ({
  id,
  ricettaId: PANE,
  formatoStampa: { id: FOGLIO, nome: 'A4 4 etichette' },
  formato: 'completo',
  copie,
  salta: 0,
  lotto: 'P1',
  lingua: 'it',
  mercato: 'ue',
  ristampaDi,
  exportId: EXPORT,
  operatore: 'Giulia',
  stampataIl: '2026-12-11T09:00:00.000Z',
});
let stampeFinte: ReturnType<typeof stampaFinta>[] = [];
let corpi: { k: string; corpo: unknown }[] = [];
let richieste: string[] = [];

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    if (k === `GET /ricette/${PANE}/etichetta/stampe`)
      return Promise.resolve(json({ stampe: stampeFinte }));
    if (k === `POST /ricette/${PANE}/etichetta/stampe`) {
      const c = JSON.parse(String(init?.body)) as { copie: number };
      stampeFinte = [stampaFinta(STAMPA, c.copie, null), ...stampeFinte];
      return Promise.resolve(json({ stampa: stampeFinte[0], export: esportazione }, 202));
    }
    if (k === `POST /ricette/${PANE}/etichetta/stampe/${STAMPA}/ristampa`) {
      const c = JSON.parse(String(init?.body)) as { copie: number };
      stampeFinte = [
        stampaFinta('ea0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', c.copie, STAMPA),
        ...stampeFinte,
      ];
      return Promise.resolve(json({ stampa: stampeFinte[0], export: esportazione }, 202));
    }
    if (k.startsWith(`GET /ricette/${PANE}/etichetta`)) {
      const q = new URL(String(url), 'http://x').searchParams;
      const lotto = q.get('lotto');
      return Promise.resolve(
        json(
          etichetta(
            lotto ? `L ${lotto}` : null,
            q.get('formato') ?? 'completo',
            q.get('mercato') ?? 'ue',
            q.get('lingua') ?? 'it',
          ),
        ),
      );
    }
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /etichette/formati': () => json({ formati: formatiStampa }),
      [`GET /export/${EXPORT}`]: () => json(esportazione),
      [`GET /ricette/${PANE}`]: () => json(dettaglio),
      [`PUT /ricette/${PANE}/etichetta`]: () => json({ ...etichetta(null), salvata: true }),
      [`POST /ricette/${PANE}/etichetta/pubblica`]: () => {
        pubblicaFinta = { token: TOKEN, dal: '2026-12-11T09:00:00.000Z' };
        return json(etichetta(null));
      },
      [`GET /e?t=${TOKEN}`]: () =>
        json({
          denominazione: 'Pane',
          ingredienti: [
            { testo: 'Farina di ', evidenza: false },
            { testo: 'frumento', evidenza: true },
          ],
          contiene: 'Contiene: glutine.',
          tracce: null,
          quantitaNetta: '500 g',
          conservazione: null,
          istruzioniUso: null,
          operatore: 'Forno Esempio',
          stabilimento: 'Via Roma 1, Verona',
          origine: null,
          nutrizione: null,
        }),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  corpi = [];
  richieste = [];
  pubblicaFinta = null;
  salvataFinta = false;
  vuotaFinta = false;
  stampeFinte = [];
});

describe('etichetta del prodotto (F-304)', () => {
  it('anteprima con allergeni in grassetto, mancanze, salvataggio e lotto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    expect(await screen.findByRole('heading', { name: 'Etichetta di Pane' })).toBeDefined();
    expect(screen.getByText('frumento').tagName).toBe('STRONG');
    expect(screen.getByText(/Da completare:/).textContent).toContain('quantità netta');
    expect(screen.getByText(/Calcolo automatico, da verificare/)).toBeDefined();
    // Nessuna durata predefinita.
    expect(
      (screen.getByLabelText('Giorni di durata dalla produzione') as HTMLInputElement).value,
    ).toBe('');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.change(screen.getByLabelText('Quantità netta'), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Unità'), { target: { value: 'g' } });
    fireEvent.change(screen.getByLabelText('Tipo di data'), { target: { value: 'scadenza' } });
    fireEvent.change(screen.getByLabelText('Giorni di durata dalla produzione'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByLabelText('Farina di frumento'));
    // F-335: stabilimento e marchio in anteprima; nel modulo l'indirizzo e il numero si propongono.
    expect(screen.getByText('Stabilimento: Via Roma 1, Verona')).toBeDefined();
    expect(screen.getByText('X 0000')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Usa «Via Roma 1, 37100 Verona (VR)»' }));
    fireEvent.click(screen.getByRole('button', { name: 'Usa «X 0000»' }));
    expect(screen.queryByRole('button', { name: /^Usa «/ })).toBeNull();
    expect(screen.queryByLabelText('Densità (g/ml)')).toBeNull();
    fireEvent.change(screen.getByLabelText('Valori nutrizionali'), { target: { value: '100ml' } });
    fireEvent.change(screen.getByLabelText('Densità (g/ml)'), { target: { value: '1,03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati dell’etichetta' }));
    expect(await screen.findByText('Dati dell’etichetta salvati.')).toBeDefined();
    expect(corpi.find((c) => c.k === `PUT /ricette/${PANE}/etichetta`)?.corpo).toMatchObject({
      quantitaNetta: 500,
      unitaQuantita: 'g',
      tipoData: 'scadenza',
      giorniDurata: 3,
      quid: [FARINA],
      denominazione: '',
      stabilimento: 'Via Roma 1, 37100 Verona (VR)',
      stabilimentoOmesso: false,
      marchioPaese: 'IT',
      marchioNumero: 'X 0000',
      nutrizionePer: '100ml',
      densitaGMl: 1.03,
    });

    fireEvent.change(screen.getByLabelText('Lotto'), { target: { value: 'P7' } });
    expect(await screen.findByText('L P7')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Scarica l’etichetta in PDF' })).toBeDefined();

    // F-305: peso variabile con peso e prezzo, inviati all'anteprima.
    fireEvent.change(screen.getByLabelText('Formato'), { target: { value: 'peso_variabile' } });
    fireEvent.change(screen.getByLabelText('Peso netto della confezione (g)'), {
      target: { value: '437' },
    });
    fireEvent.change(screen.getByLabelText('Prezzo al kg (€)'), { target: { value: '12,35' } });
    await waitFor(() => {
      expect(
        richieste.some(
          (k) =>
            k.includes('formato=peso_variabile') &&
            k.includes('pesoNettoG=437') &&
            k.includes('prezzoKg=12.35'),
        ),
      ).toBe(true);
    });
    fireEvent.change(screen.getByLabelText('Prezzo al kg (€)'), { target: { value: 'x' } });
    expect(await screen.findAllByText('Inserisci un numero valido.')).toHaveLength(1);
  });

  it('numero non valido: nessun invio', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    fireEvent.change(await screen.findByLabelText('Quantità netta'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati dell’etichetta' }));
    await waitFor(() => {
      expect(screen.getByText('Inserisci un numero valido.')).toBeDefined();
    });
    expect(richieste.some((k) => k.startsWith('PUT'))).toBe(false);
  });

  it('GTIN con cifra di controllo errata: nessun invio; codice scelto nell’anteprima (F-306)', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    fireEvent.change(await screen.findByLabelText('GTIN (codice EAN) del prodotto'), {
      target: { value: '9520123456789' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati dell’etichetta' }));
    expect(await screen.findByText(/GTIN non valido/)).toBeDefined();
    expect(richieste.some((k) => k.startsWith('PUT'))).toBe(false);
    fireEvent.change(screen.getByLabelText('Codice da stampare'), {
      target: { value: 'gs1_128' },
    });
    await waitFor(() => {
      expect(richieste.some((k) => k.includes('codice=gs1_128'))).toBe(true);
    });
    // Il cartello dello sfuso non porta codici.
    fireEvent.change(screen.getByLabelText('Formato'), { target: { value: 'sfuso' } });
    expect(screen.queryByLabelText('Codice da stampare')).toBeNull();
  });

  it('pagina pubblica: attivazione con link e QR (F-309)', async () => {
    salvataFinta = true;
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    expect(await screen.findByText('Pagina pubblica non attiva.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Attiva la pagina pubblica' }));
    const link = await screen.findByRole('link', { name: new RegExp(`/e\\?t=${TOKEN}$`) });
    expect(link.getAttribute('href')).toBe(`${window.location.origin}/e?t=${TOKEN}`);
    expect(
      screen
        .getByRole('img', { name: 'QR della pagina pubblica del prodotto' })
        .getAttribute('src'),
    ).toContain(`/ricette/${PANE}/etichetta/qr.svg`);
    expect(screen.getByRole('button', { name: 'Disattiva la pagina pubblica' })).toBeDefined();
  });

  it('F-336: il modello su misura si adatta, dice che cosa resta fuori e chiede il PDF', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    await screen.findByRole('heading', { name: 'Etichetta di Pane' });
    expect(screen.queryByLabelText('Larghezza (mm)')).toBeNull();
    fireEvent.change(screen.getByLabelText('Formato'), { target: { value: 'su_misura' } });
    const larghezza = await screen.findByLabelText<HTMLInputElement>('Larghezza (mm)');
    const altezza = screen.getByLabelText<HTMLInputElement>('Altezza (mm)');
    expect([larghezza.value, altezza.value]).toEqual(['100', '100']);
    expect(await screen.findByText(/^Carattere: 9 pt\./)).toBeDefined();
    // L'anteprima ha le misure vere.
    const vera = screen.getByRole('group', { name: 'Etichetta a misura vera' });
    expect(vera.querySelector<HTMLElement>('[lang=it]')?.style.width).toBe('100mm');
    // Anche le etichette piccole (70 × 37 mm) ora bastano.
    expect(
      Array.from(screen.getByLabelText<HTMLSelectElement>('Formato di stampa').options).map(
        (o) => o.text,
      ),
    ).toContain('A4 piccole');

    const pdf = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: 'Scarica l’etichetta in PDF' });
    fireEvent.change(larghezza, { target: { value: '30' } });
    fireEvent.change(altezza, { target: { value: '15' } });
    const avviso = await screen.findByText(/Non ci sta nemmeno con il carattere minimo \(6,6 pt/);
    expect(avviso.textContent).toContain('Sede dello stabilimento, Marchio di identificazione');
    expect(pdf().disabled).toBe(true);
    fireEvent.change(larghezza, { target: { value: '5' } });
    expect(await screen.findByText(/Da 15 a 180 mm di larghezza/)).toBeDefined();
    expect(pdf().disabled).toBe(true);

    fireEvent.change(larghezza, { target: { value: '62,5' } });
    fireEvent.change(altezza, { target: { value: '50' } });
    fireEvent.click(screen.getByLabelText('Confezione con la faccia più grande sotto 80 cm²'));
    fireEvent.click(pdf());
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /export')?.corpo).toMatchObject({
        tipo: 'etichetta_prodotto',
        formato: 'su_misura',
        larghezzaMm: 62.5,
        altezzaMm: 50,
        confezionePiccola: true,
      });
    });
    // I modelli parziali ricordano che il resto deve stare sulla confezione.
    fireEvent.change(screen.getByLabelText('Formato'), { target: { value: 'ingredienti' } });
    expect(await screen.findByText(/Riporta solo questa parte/)).toBeDefined();
    expect(screen.queryByLabelText('Codice da stampare')).toBeNull();
  });

  it('F-336: un modello ancora senza dati non si stampa', async () => {
    vuotaFinta = true;
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    await screen.findByRole('heading', { name: 'Etichetta di Pane' });
    fireEvent.change(screen.getByLabelText('Formato'), { target: { value: 'nutrizione' } });
    // Accanto alle misure e al posto del modulo per fogli e rotoli.
    await waitFor(() => {
      expect(screen.getAllByText(/non c’è ancora niente da stampare/)).toHaveLength(2);
    });
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Scarica l’etichetta in PDF' })
        .disabled,
    ).toBe(true);
    expect(screen.queryByLabelText('Formato di stampa')).toBeNull();
  });

  it('F-337: paese di vendita, lingue e modelli ammessi, dati per Regno Unito e Svizzera', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    await screen.findByRole('heading', { name: 'Etichetta di Pane' });
    const paese = screen.getByLabelText<HTMLSelectElement>('Paese di vendita');
    const opzioni = (nome: string) =>
      [...screen.getByLabelText<HTMLSelectElement>(nome).options].map((o) => o.value);
    expect(paese.value).toBe('ue');
    expect(opzioni('Formato')).toContain('sfuso');
    const importatore = 'Nome e indirizzo dell’importatore';
    const sezione = screen.getByLabelText(importatore).closest('details');
    expect(sezione?.open).toBe(false);

    fireEvent.change(paese, { target: { value: 'uk' } });
    expect(sezione?.open).toBe(true);
    expect(opzioni('Lingua dell’etichetta')).toEqual(['en']);
    expect(opzioni('Formato')).not.toContain('sfuso');
    expect(await screen.findByText(/Imported by:/)).toBeDefined();
    expect(richieste.some((k) => /mercato=uk/.test(k) && /lingua=en/.test(k))).toBe(true);

    fireEvent.change(paese, { target: { value: 'ch' } });
    expect(opzioni('Lingua dell’etichetta')).toEqual(['it', 'de', 'fr']);
    expect(await screen.findByText(/Paese di produzione: Italia/)).toBeDefined();

    fireEvent.change(screen.getByLabelText(importatore), { target: { value: 'Esempio Ltd' } });
    fireEvent.change(screen.getByLabelText('Paese di produzione'), {
      target: { value: 'IT' },
    });
    // Le caselle compaiono solo dopo aver detto che la valutazione è stata fatta.
    expect(screen.queryByLabelText('Soia')).toBeNull();
    fireEvent.click(screen.getByLabelText('Le ho valutate'));
    fireEvent.click(screen.getByLabelText('Soia'));
    fireEvent.click(screen.getByLabelText('Senape'));
    fireEvent.click(screen.getByLabelText('Senape'));
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati dell’etichetta' }));
    expect(await screen.findByText('Dati dell’etichetta salvati.')).toBeDefined();
    expect(corpi.find((c) => c.k === `PUT /ricette/${PANE}/etichetta`)?.corpo).toMatchObject({
      importatoreUk: 'Esempio Ltd',
      paeseProduzione: 'IT',
      origineIngredienti: '',
      contaminazioni: ['soia'],
    });

    // Tornando all'Unione europea la lingua scelta resta.
    fireEvent.change(paese, { target: { value: 'ue' } });
    expect(screen.getByLabelText<HTMLSelectElement>('Lingua dell’etichetta').value).toBe('it');
  });

  it('F-307: stampa su fogli con il formato adatto, registro e ristampa', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${PANE}/etichetta`);
    const scelta = await screen.findByLabelText<HTMLSelectElement>('Formato di stampa');
    // Il formato con posti 70 × 37 mm non entra: escluso e segnalato.
    expect(
      await screen.findByText(/posti troppo piccoli per questa etichetta: A4 piccole/),
    ).toBeDefined();
    expect(Array.from(scelta.options).map((o) => o.text)).toEqual([
      'Scegli il formato',
      'A4 4 etichette',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Registra la stampa e prepara il PDF' }));
    expect(corpi.some((c) => c.k.endsWith('/etichetta/stampe'))).toBe(false);
    fireEvent.change(scelta, { target: { value: FOGLIO } });
    fireEvent.change(screen.getByLabelText('Numero di etichette'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Posti già usati sul primo foglio'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registra la stampa e prepara il PDF' }));
    expect(await screen.findByText('Da 0 a 3.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Posti già usati sul primo foglio'), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText('Lotto'), { target: { value: 'P1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registra la stampa e prepara il PDF' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/etichetta/stampe'))?.corpo).toMatchObject({
        formatoStampaId: FOGLIO,
        copie: 6,
        salta: 1,
        lotto: 'P1',
        formato: 'completo',
      });
    });
    expect(await screen.findByRole('button', { name: 'Apri il PDF' })).toBeDefined();
    expect(
      await screen.findByText(/6 etichette · A4 4 etichette · completa · lotto P1 · Giulia/),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^Ristampa le etichette del/ }));
    const campi = screen.getAllByLabelText<HTMLInputElement>('Numero di etichette');
    fireEvent.change(campi.at(-1) as HTMLInputElement, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registra la ristampa e prepara il PDF' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/ristampa'))?.corpo).toEqual({
        copie: 2,
        formatoStampaId: FOGLIO,
      });
    });
    expect(await screen.findByText(/2 etichette .*\(ristampa\)/)).toBeDefined();
  });
});

describe('pagina pubblica del prodotto (F-309)', () => {
  it('senza accesso: solo le informazioni dell’etichetta, allergeni in grassetto', async () => {
    rispondi();
    await apriPagina(`/e?t=${TOKEN}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pane' })).toBeDefined();
    expect(screen.getByText('frumento').tagName).toBe('STRONG');
    expect(screen.getByText('Contiene: glutine.')).toBeDefined();
    expect(screen.getByText(/vale quanto riportato sulla confezione/)).toBeDefined();
    // Nessuna chiamata che richieda la sessione dell'azienda.
    expect(richieste.some((k) => k.startsWith('GET /contesto'))).toBe(false);
  });

  it('link disattivato o non valido', async () => {
    rispondi();
    await apriPagina(`/e?t=${'cd'.repeat(32)}`);
    expect(await screen.findByText(/il produttore ha disattivato/)).toBeDefined();
  });

  it('token non valido: nessuna richiesta', async () => {
    rispondi();
    await apriPagina('/e?t=x');
    expect(await screen.findByText(/il produttore ha disattivato/)).toBeDefined();
    expect(richieste.some((k) => k.startsWith('GET /e?'))).toBe(false);
  });
});
