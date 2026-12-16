/** Piano HACCP (F-060): elenco, nuovo piano, sezioni in bozza e in sola lettura. */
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

const P1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const SZ1 = 'c1c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const SZ2 = 'c2c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R1 = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F1 = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F2 = 'e2e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F3 = 'e3e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PE1 = 'f1f00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PE2 = 'f2f00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
// ESEMPIO – da definire dal consulente HACCP: matrice usata solo per la prova.
const MATRICE = {
  nome: 'Prova',
  assi: [
    {
      chiave: 'probabilita',
      etichetta: 'Probabilità',
      livelli: [
        { valore: 1, etichetta: 'Bassa' },
        { valore: 3, etichetta: 'Alta' },
      ],
    },
    {
      chiave: 'gravita',
      etichetta: 'Gravità',
      livelli: [
        { valore: 1, etichetta: 'Lieve' },
        { valore: 2, etichetta: 'Grave' },
      ],
    },
  ],
  operazione: 'prodotto',
  soglie: [
    { da: 0, etichetta: 'Basso', colore: 'verde' },
    { da: 6, etichetta: 'Alto', colore: 'rosso' },
  ],
};
const fasi = [
  {
    id: F1,
    codice: 'F1',
    nome: 'Ricevimento',
    descrizione: null,
    ordine: 0,
    precedenti: [],
    posizione: null,
  },
  {
    id: F2,
    codice: null,
    nome: 'Cottura',
    descrizione: 'In forno',
    ordine: 1,
    precedenti: [F1],
    posizione: null,
  },
];
const riferimento = {
  id: R1,
  titolo: 'Riferimento di prova',
  estremi: 'Estremi di prova',
  articolo: null,
  url: null,
  note: null,
  verificatoIl: null,
  codiceCatalogo: null,
};
const piano = {
  id: P1,
  sedeId: null,
  titolo: 'Piano HACCP Trattoria',
  versione: { id: V1, numero: 1, stato: 'bozza' },
};
const sezioni = [
  {
    id: SZ1,
    chiave: 'attivita',
    titolo: 'Descrizione dell’attività',
    contenuto: '## Cucina\n- **primi** piatti\n- secondi\n\n<b>non html</b>',
    ordine: 0,
    riferimenti: [{ id: R1, titolo: 'Riferimento di prova', estremi: 'Estremi di prova' }],
  },
  { id: SZ2, chiave: 'gruppo', titolo: 'Gruppo di lavoro', contenuto: '', ordine: 1 },
];
const pericoli = [
  {
    id: PE1,
    faseId: F2,
    categoria: 'biologico',
    descrizione: 'Pericolo di prova',
    valutazione: { probabilita: 3, gravita: 2 },
    esito: { punteggio: 6, soglia: { etichetta: 'Alto', colore: 'rosso' } },
    significativo: true,
    misureControllo: 'Misura di prova',
  },
];
const PC1 = 'a9a90000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PC2 = 'a9a80000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const puntoCritico = {
  id: PC1,
  faseId: F2,
  pericoloId: PE1,
  tipo: 'CCP',
  codice: 'CCP1',
  limitiCritici: 'Testo del consulente',
  monitoraggio: null,
  azioniCorrettive: null,
  verifiche: null,
  responsabile: 'Giulia',
  puntiCollegati: 2,
};
const FIRMA = 'b8b80000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const voceV1 = {
  id: V1,
  numero: 1,
  stato: 'bozza',
  noteRevisione: null,
  notaRifiuto: null,
  inviataIl: null,
  approvataIl: null,
  approvataDa: null,
  hashSnapshot: null,
};
const V2 = 'b2b20000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PR1 = 'c3c30000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let proposteAperte: unknown[] = [];
// F-332: per il Dipendente le proposte rispondono «non trovato».
let proposteNonTrovate = false;
/** F-153: bozza senza fasi (il questionario si propone solo lì). */
let senzaFasi = false;
const riesameVuoto = {
  piano: { id: P1, titolo: 'Piano HACCP', sedeId: S },
  configurazione: { intervallo: null, prossimoIl: null, preavvisoGiorni: null },
  stato: 'non_programmato',
  puoScrivere: false,
  puoConfigurare: false,
  puoFirmare: false,
  riesami: [],
  proposteAperte: [],
  versioniPiano: [],
  manuali: [],
};

// F-330: schede dei prodotti della versione.
let prodottiVersione: unknown = { congelati: false, prodotti: [] };
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(livello = 'gestione', modificabile = true, stato = 'bozza') {
  const ctx = {
    ...contesto,
    permessi: {
      ...contesto.permessi,
      piano: { livello, approvazione: stato === 'in_approvazione' },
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
      'GET /sedi?archiviate=false': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /piani': () => json({ piani: [piano] }),
      // Richieste secondarie della pagina (riesame F-228, pacchetto offline F-095).
      [`GET /piani/${P1}/riesame`]: () => json(riesameVuoto),
      [`GET /sedi/${S}/compilazioni`]: () => json({ versione: 'v0', compilazioni: [] }),
      'POST /export': () =>
        json(
          {
            id: 'e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            tipo: 'piano',
            sedeId: null,
            dal: null,
            al: null,
            versione: 1,
            stato: 'in_coda',
            creatoIl: new Date().toISOString(),
            completatoIl: null,
            scadeIl: null,
            impronta: null,
            url: null,
          },
          202,
        ),
      'POST /piani': () => json(piano, 201),
      [`GET /piani/${P1}`]: () =>
        json({
          piano: { ...piano, versione: { ...piano.versione, stato } },
          versioni: [{ ...voceV1, stato }],
          versioneInVigoreId: null,
          sezioni,
          modificabile,
          fasi: senzaFasi ? [] : fasi,
          diagrammaFileId: null,
          pericoli,
          puntiCritici: [puntoCritico],
        }),
      [`GET /piani/${P1}/proposte`]: () =>
        proposteNonTrovate
          ? json({ codice: 'NON_TROVATO', messaggio: 'Risorsa non trovata' }, 404)
          : json({ proposte: proposteAperte }),
      [`GET /versioni/${V1}/prodotti`]: () => json(prodottiVersione),
      [`POST /piani/${P1}/proposte/prepara`]: () =>
        json({ ...voceV1, id: V2, numero: 2, noteRevisione: 'Aggiornamenti proposti' }),
      [`POST /proposte/${PR1}/ignora`]: () => json(proposteAperte[0]),
      [`POST /versioni/${V1}/invia`]: () => json({ ...voceV1, stato: 'in_approvazione' }),
      [`POST /versioni/${V1}/esito`]: () => json({ ...voceV1, stato: 'approvata' }),
      'POST /firme': () =>
        json(
          {
            id: FIRMA,
            entitaTipo: 'piano_versione',
            entitaId: V1,
            azione: 'approva',
            utente: { id: me.utente.id, nome: 'Ahmed' },
            firmataIl: '2026-10-02T10:00:00.000Z',
            metodo: 'conferma_autenticata',
            hashContenuto: 'a'.repeat(64),
            immagineFileId: null,
          },
          201,
        ),
      [`POST /versioni/${V1}/punti-critici`]: () => json({ ...puntoCritico, id: PC2 }, 201),
      'GET /matrice-rischio': () => json({ matrice: MATRICE }),
      'PUT /matrice-rischio': () => json({ matrice: MATRICE }),
      [`POST /versioni/${V1}/pericoli`]: () => json({ ...pericoli[0], id: PE2 }, 201),
      [`PATCH /versioni/${V1}/pericoli/${PE1}`]: () => json(pericoli[0]),
      [`PATCH /versioni/${V1}/fasi/${F1}`]: () =>
        json({ ...fasi[0], ...(corpi.at(-1)?.corpo as object) }),
      [`PATCH /versioni/${V1}/fasi/${F2}`]: () =>
        json({ ...fasi[1], ...(corpi.at(-1)?.corpo as object) }),
      [`POST /versioni/${V1}/fasi`]: () =>
        json(
          {
            id: F3,
            codice: null,
            nome: 'Servizio',
            descrizione: null,
            ordine: 2,
            precedenti: [F2],
            posizione: null,
          },
          201,
        ),
      'GET /riferimenti': () => json({ riferimenti: [riferimento] }),
      'PUT /riferimenti/collegamenti': () => json({ riferimenti: [riferimento] }),
      [`PATCH /versioni/${V1}/sezioni/${SZ2}`]: () => json({ ...sezioni[1], contenuto: 'Testo' }),
      [`PUT /versioni/${V1}/sezioni/ordine`]: () => json({ sezioni }),
      [`DELETE /versioni/${V1}/sezioni/${SZ2}`]: () => new Response(null, { status: 204 }),
      [`POST /versioni/${V1}/questionario`]: () =>
        json({ fasi: 3, sezioniCompilate: ['processo'], sezioniSaltate: ['attivita'] }, 201),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  proposteAperte = [];
  senzaFasi = false;
  corpi = [];
  prodottiVersione = { congelati: false, prodotti: [] };
});

describe('piano HACCP', () => {
  it('elenco e nuovo piano: si apre il piano creato', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/piano`);
    expect(await screen.findByText('Piano HACCP Trattoria')).toBeDefined();
    // F-270: il modulo sta nel pannello aperto da «Nuovo piano».
    expect(screen.queryByRole('form', { name: 'Nuovo piano' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo piano' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo piano' });
    fireEvent.change(within(modulo).getByLabelText('Titolo del piano'), {
      target: { value: 'Piano 2026' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Crea il piano' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/piano/${P1}`);
    });
    expect(corpi[0]).toEqual({ k: 'POST /piani', corpo: { titolo: 'Piano 2026', sedeId: null } });
  });

  it('bozza: markdown come testo, modifica, ordine ed eliminazione con conferma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(await screen.findByText('Cucina')).toBeDefined();
    expect(screen.getByText('primi').tagName).toBe('STRONG');
    // Nessun HTML interpretato.
    expect(document.querySelector('b')).toBeNull();
    expect(screen.getByText('Sezione da completare.')).toBeDefined();
    // F-065: riferimenti collegati alla sezione.
    expect(screen.getByText('Riferimento di prova · Estremi di prova')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Modifica la sezione Gruppo di lavoro' }));
    const editor = screen.getByRole('form', { name: 'Modifica la sezione Gruppo di lavoro' });
    fireEvent.change(within(editor).getByLabelText('Contenuto'), { target: { value: 'Testo' } });
    fireEvent.click(await within(editor).findByLabelText('Riferimento di prova'));
    fireEvent.click(within(editor).getByRole('button', { name: 'Salva la sezione' }));
    // F-270: salvata la sezione il pannello si chiude; ordine ed eliminazione stanno nel menu.
    expect(await screen.findByText('Sezione salvata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    const menu = () => screen.getByRole('button', { name: 'Altre azioni per Gruppo di lavoro' });
    fireEvent.click(menu());
    fireEvent.click(screen.getByRole('button', { name: 'Sposta su Gruppo di lavoro' }));
    fireEvent.click(menu());
    fireEvent.click(screen.getByRole('button', { name: 'Elimina la sezione Gruppo di lavoro' }));
    expect(screen.getByRole('dialog', { name: 'Elimina la sezione' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Conferma: elimina Gruppo di lavoro' }));
    await waitFor(() => {
      expect(corpi.map((c) => c.k)).toEqual([
        `PATCH /versioni/${V1}/sezioni/${SZ2}`,
        'PUT /riferimenti/collegamenti',
        `PUT /versioni/${V1}/sezioni/ordine`,
      ]);
    });
    expect(corpi[0]?.corpo).toEqual({ titolo: 'Gruppo di lavoro', contenuto: 'Testo' });
    expect(corpi[1]?.corpo).toEqual({
      entitaTipo: 'piano_sezione',
      entitaId: SZ2,
      riferimenti: [R1],
    });
    expect(corpi[2]?.corpo).toEqual({ ordine: [SZ2, SZ1] });
    await waitFor(() => {
      expect(fetchFinto.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
    });
  });

  it('sola lettura: nessun comando di modifica', async () => {
    rispondi('lettura', false);
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(await screen.findByText('Cucina')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Modifica la sezione/ })).toBeNull();
    for (const nome of ['Nuova sezione', 'Nuova fase', 'Nuovo pericolo', 'Nuovo punto critico'])
      expect(screen.queryByRole('button', { name: nome })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Altre azioni per/ })).toBeNull();
  });

  it('F-270: indice delle sezioni a lato e nuova sezione nel pannello', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    const indice = await screen.findByRole('navigation', { name: 'In questa pagina' });
    const voci = within(indice).getAllByRole('link');
    expect(voci.map((a) => a.textContent.trim())).toEqual([
      'Sezioni del piano',
      'Descrizione dell’attività',
      'Gruppo di lavoro',
      'Descrizione dei prodotti',
      'Fasi di processo 2',
      'Diagramma delle fasi',
      'Analisi dei pericoli 1',
      'Punti critici 1',
    ]);
    // Ogni voce porta a un punto che esiste nella pagina.
    for (const a of voci)
      expect(document.getElementById(a.getAttribute('href')?.slice(1) ?? '')).not.toBeNull();
    expect(screen.queryByRole('form', { name: 'Nuova sezione' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova sezione' }));
    const modulo = screen.getByRole('form', { name: 'Nuova sezione' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi la sezione' }));
    expect(within(modulo).getByText('Campo obbligatorio')).toBeDefined();
    expect(corpi).toEqual([]);
  });

  it('catalogo dei riferimenti (F-065): nuovo riferimento ed eliminazione con conferma', async () => {
    rispondi();
    fetchFinto.mockImplementation((url, init) => {
      const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
      if (init?.body && typeof init.body === 'string')
        corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
      const mappa: Record<string, () => Response> = {
        'GET /me': () => json(me),
        'GET /contesto': () => json(contesto),
        'GET /sedi': () => json({ sedi: [sede] }),
        'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
        'GET /riferimenti': () => json({ riferimenti: [riferimento] }),
        'POST /riferimenti': () => json(riferimento, 201),
        [`DELETE /riferimenti/${R1}`]: () => new Response(null, { status: 204 }),
        'GET /riferimenti/catalogo-piattaforma': () => json({ voci: [] }),
      };
      const g = mappa[k];
      return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
    });
    await apriPagina(`/t/${T}/riferimenti`);
    expect(await screen.findByText('Riferimento di prova')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo riferimento' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo riferimento' });
    fireEvent.change(within(modulo).getByLabelText('Titolo'), { target: { value: 'Altro' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi il riferimento' }));
    expect(await screen.findByText('Riferimento salvato.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Elimina Riferimento di prova' }));
    fireEvent.click(screen.getByRole('button', { name: 'Conferma: elimina Riferimento di prova' }));
    await waitFor(() => {
      expect(corpi[0]).toMatchObject({ k: 'POST /riferimenti', corpo: { titolo: 'Altro' } });
      expect(fetchFinto.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
    });
  });

  it('catalogo di partenza (F-105): voci con link e data, importazione delle scelte', async () => {
    rispondi();
    // ESEMPIO – valore dimostrativo: voci ridotte del catalogo di piattaforma.
    const voce = (codice: string, ambito: string, titolo: string, importatoId: string | null) => ({
      codice,
      ambito,
      titolo,
      estremi: `Estremi ${codice}`,
      articolo: null,
      url: 'https://eur-lex.europa.eu/legal-content/IT/ALL/?uri=CELEX:32004R0852',
      note: null,
      verificatoIl: '2026-12-12',
      importatoId,
    });
    const importato = { ...riferimento, verificatoIl: '2026-12-12', codiceCatalogo: 'ue-852' };
    fetchFinto.mockImplementation((url, init) => {
      const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
      if (init?.body && typeof init.body === 'string')
        corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
      const mappa: Record<string, () => Response> = {
        'GET /me': () => json(me),
        'GET /contesto': () => json(contesto),
        'GET /sedi': () => json({ sedi: [sede] }),
        'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
        'GET /riferimenti': () => json({ riferimenti: [importato] }),
        'GET /riferimenti/catalogo-piattaforma': () =>
          json({
            voci: [
              voce('ue-852', 'ue', 'Igiene dei prodotti alimentari', R1),
              voce('ue-178', 'ue', 'Legislazione alimentare', null),
              voce('it-27', 'nazionale', 'Controlli ufficiali', null),
            ],
          }),
        'POST /riferimenti/catalogo-piattaforma/importa': () =>
          json({ importati: 1, giaPresenti: 0, riferimenti: [] }),
      };
      const g = mappa[k];
      return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
    });
    await apriPagina(`/t/${T}/riferimenti`);
    // Il riferimento importato mostra la data di verifica e la provenienza.
    expect(await screen.findByText('Dal catalogo di partenza')).toBeDefined();
    expect(screen.getAllByText('Verificato il 12/12/2026').length).toBeGreaterThan(0);

    // Nei test vale il telefono: le azioni della barra stanno nel menu «⋯».
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    fireEvent.click(screen.getByRole('button', { name: 'Catalogo di partenza' }));
    const catalogo = screen.getByRole('form', { name: 'Catalogo di partenza' });
    expect(await within(catalogo).findByText('Legislazione alimentare')).toBeDefined();
    expect(within(catalogo).getByRole('group', { name: 'Norme nazionali' })).toBeDefined();
    const gia = within(catalogo).getByRole('checkbox', { name: /Igiene dei prodotti alimentari/ });
    expect((gia as HTMLInputElement).disabled).toBe(true);
    expect(within(catalogo).getByText('Già nel catalogo dell’azienda')).toBeDefined();

    // Senza scelte non parte nulla.
    fireEvent.click(within(catalogo).getByRole('button', { name: 'Importa le voci scelte' }));
    expect(await within(catalogo).findByText('Scegli almeno una voce da importare.')).toBeDefined();
    fireEvent.click(within(catalogo).getByRole('checkbox', { name: /Legislazione alimentare/ }));
    fireEvent.click(within(catalogo).getByRole('checkbox', { name: /Controlli ufficiali/ }));
    fireEvent.click(within(catalogo).getByRole('button', { name: 'Importa le voci scelte' }));
    expect(await within(catalogo).findByText('Voci importate: 1. Già presenti: 0.')).toBeDefined();
    expect(
      corpi.find((c) => c.k === 'POST /riferimenti/catalogo-piattaforma/importa')?.corpo,
    ).toEqual({ codici: ['ue-178', 'it-27'] });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('fasi di processo (F-061): diagramma testuale e nuova fase con predecessore', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    // Il nome compare nell'elenco e nel diagramma (F-096).
    expect((await screen.findAllByText('F1 · Ricevimento')).length).toBe(2);
    expect(screen.getByText('Dopo: Ricevimento')).toBeDefined();
    expect(screen.queryByRole('form', { name: 'Nuova fase' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova fase' }));
    const modulo = screen.getByRole('form', { name: 'Nuova fase' });
    fireEvent.change(within(modulo).getByLabelText('Nome della fase'), {
      target: { value: 'Servizio' },
    });
    fireEvent.click(within(modulo).getByLabelText('Cottura'));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi la fase' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /versioni/${V1}/fasi`)?.corpo).toEqual({
        nome: 'Servizio',
        codice: '',
        descrizione: '',
        precedenti: [F2],
      });
    });
    expect(await screen.findByText('Fase salvata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    rispondi('lettura', false);
    await apriPagina(`/t/${T}/piano/${P1}`);
    await screen.findAllByText('F1 · Ricevimento');
    expect(screen.queryByRole('button', { name: 'Nuova fase' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Modifica la fase/ })).toBeNull();
  });

  it('pericoli (F-062): valore della matrice e nuovo pericolo per fase', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(await screen.findByText('Biologico · Pericolo di prova')).toBeDefined();
    expect(await screen.findByText('Valore 6 · Alto')).toBeDefined();
    expect(screen.getByText('Probabilità: Alta · Gravità: Grave')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo pericolo' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo pericolo' });
    fireEvent.change(within(modulo).getByLabelText('Fase'), { target: { value: F1 } });
    fireEvent.change(within(modulo).getByLabelText('Categoria'), {
      target: { value: 'allergene' },
    });
    fireEvent.change(within(modulo).getByLabelText('Descrizione del pericolo'), {
      target: { value: 'Contaminazione' },
    });
    fireEvent.change(await within(modulo).findByLabelText('Probabilità'), {
      target: { value: '1' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi il pericolo' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /versioni/${V1}/pericoli`)?.corpo).toEqual({
        faseId: F1,
        categoria: 'allergene',
        descrizione: 'Contaminazione',
        valutazione: { probabilita: 1 },
        significativo: false,
        misureControllo: '',
      });
    });
  });

  it('matrice del rischio (F-062): editor con livelli e soglie per riga', async () => {
    rispondi();
    await apriPagina(`/t/${T}/matrice-rischio`);
    const livelli = await screen.findByLabelText('Livelli dell’asse 1');
    expect((livelli as HTMLTextAreaElement).value).toBe('1 Bassa\n3 Alta');
    fireEvent.change(screen.getByLabelText('Soglie'), {
      target: { value: '0 Basso verde\n4 Medio giallo\n6 Alto rosso' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la matrice' }));
    expect(await screen.findByText('Matrice salvata.')).toBeDefined();
    expect(
      (corpi.find((c) => c.k === 'PUT /matrice-rischio')?.corpo as { soglie: unknown[] }).soglie,
    ).toHaveLength(3);
  });

  it('matrice del rischio (F-270): chi non la modifica la legge senza campi', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/matrice-rischio`);
    const matrice = await screen.findByRole('region', { name: 'Prova' });
    expect(within(matrice).getByRole('heading', { name: 'Probabilità' })).toBeDefined();
    expect(within(matrice).getByText('3 Alta')).toBeDefined();
    expect(within(matrice).getByRole('heading', { name: 'Soglie' })).toBeDefined();
    // Chi definisce la matrice resta scritto in pagina, non dietro l'aiuto.
    expect(screen.getByText(/li definisce il consulente HACCP/)).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Salva la matrice' })).toBeNull();
  });

  it('pericoli (F-160): modifica nel pannello con i valori attuali', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Modifica il pericolo Pericolo di prova' }),
    );
    const modulo = screen.getByRole('form', { name: 'Modifica il pericolo Pericolo di prova' });
    expect(
      (within(modulo).getByLabelText('Descrizione del pericolo') as HTMLInputElement).value,
    ).toBe('Pericolo di prova');
    expect(
      (within(modulo).getByLabelText('Pericolo significativo') as HTMLInputElement).checked,
    ).toBe(true);
    fireEvent.change(await within(modulo).findByLabelText('Gravità'), { target: { value: '1' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il pericolo' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /versioni/${V1}/pericoli/${PE1}`)?.corpo).toEqual({
        faseId: F2,
        categoria: 'biologico',
        descrizione: 'Pericolo di prova',
        valutazione: { probabilita: 3, gravita: 1 },
        significativo: true,
        misureControllo: 'Misura di prova',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: /Modifica il pericolo/ })).toBeNull();
    });
  });

  it('punti critici (F-063): punti collegati per codice e nuovo punto critico', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(await screen.findByText('CCP CCP1 · Cottura')).toBeDefined();
    expect(screen.getByText('Collegato a 2 punti di controllo')).toBeDefined();
    expect(screen.getByText('Per: Pericolo di prova')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo punto critico' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo punto critico' });
    fireEvent.change(within(modulo).getByLabelText('Fase'), { target: { value: F1 } });
    fireEvent.change(within(modulo).getByLabelText('Tipo (scelto dal consulente)'), {
      target: { value: 'CP' },
    });
    fireEvent.change(within(modulo).getByLabelText('Codice'), { target: { value: 'CP2' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi il punto critico' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /versioni/${V1}/punti-critici`)?.corpo).toEqual({
        faseId: F1,
        pericoloId: null,
        tipo: 'CP',
        codice: 'CP2',
        limitiCritici: '',
        monitoraggio: '',
        azioniCorrettive: '',
        verifiche: '',
        responsabile: '',
      });
    });
  });

  it('revisioni (F-064): invio della bozza e approvazione con firma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    fireEvent.change(await screen.findByLabelText('Note per chi approva (facoltative)'), {
      target: { value: 'Prima stesura' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invia in approvazione' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /versioni/${V1}/invia`)?.corpo).toEqual({
        note: 'Prima stesura',
      });
    });
    cleanup();
    corpi = [];
    rispondi('gestione', false, 'in_approvazione');
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(
      await screen.findByText('In attesa di approvazione: il contenuto non è modificabile.'),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuova sezione' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Approva' }));
    expect(
      await screen.findByText(/Approvi la versione 1 di «Piano HACCP Trattoria»/),
    ).toBeDefined();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Firma' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /versioni/${V1}/esito`)?.corpo).toEqual({
        esito: 'approvata',
        firmaId: FIRMA,
      });
    });
    expect(corpi.find((c) => c.k === 'POST /firme')?.corpo).toMatchObject({
      entitaTipo: 'piano_versione',
      entitaId: V1,
      azione: 'approva',
    });
  });

  it('proposte (F-152): elenco con le sezioni da rivedere, prepara la revisione o ignora', async () => {
    proposteAperte = [
      {
        id: PR1,
        evento: 'punto_controllo',
        entitaId: F1,
        descrizione: 'Nuovo punto di controllo: Frigo nuovo',
        sezioni: ['attivita', 'registrazioni'],
        creataIl: '2026-10-02T10:00:00.000Z',
      },
    ];
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(await screen.findByText('1 proposta di aggiornamento')).toBeDefined();
    expect(screen.getByText('Da rivedere: Descrizione dell’attività, registrazioni')).toBeDefined();
    fireEvent.click(
      screen.getByRole('button', { name: 'Ignora: Nuovo punto di controllo: Frigo nuovo' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Prepara la revisione' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /piani/${P1}/proposte/prepara`)?.corpo).toEqual({
        proposte: [PR1],
      });
    });
    expect(
      fetchFinto.mock.calls.some(([url]) => String(url).endsWith(`/proposte/${PR1}/ignora`)),
    ).toBe(true);
  });

  it('esporta in PDF (F-078) la versione mostrata', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Esporta in PDF la versione 1' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /export')?.corpo).toMatchObject({ tipo: 'piano' });
    });
    expect(
      (corpi.find((c) => c.k === 'POST /export')?.corpo as { versioneId: string }).versioneId,
    ).toMatch(/^[0-9a-f-]{36}$/);
    expect(
      await screen.findByRole('link', { name: 'Lo trovi in Le mie esportazioni' }),
    ).toBeDefined();
  });

  it('diagramma delle fasi (F-096): CCP evidenziato, spostamento da tastiera, collegamento e rimozione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    const cottura = await screen.findByRole('button', {
      name: 'Fase Cottura (CCP): trascina o usa le frecce per spostarla',
    });
    const ricevimento = screen.getByRole('button', {
      name: 'Fase Ricevimento: trascina o usa le frecce per spostarla',
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.keyDown(ricevimento, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /versioni/${V1}/fasi/${F1}`)?.corpo).toEqual({
        posizione: { x: 44, y: 24 },
      });
    });
    // Collegamento: tocco sulla fase di origine e poi su quella successiva.
    fireEvent.click(screen.getByRole('button', { name: 'Collega due fasi' }));
    fireEvent.pointerDown(cottura);
    fireEvent.pointerUp(cottura);
    expect(screen.getByText('Da «Cottura»: tocca la fase successiva.')).toBeDefined();
    fireEvent.pointerDown(ricevimento);
    fireEvent.pointerUp(ricevimento);
    await waitFor(() => {
      expect(corpi.filter((c) => c.k === `PATCH /versioni/${V1}/fasi/${F1}`).at(-1)?.corpo).toEqual(
        { precedenti: [F2] },
      );
    });
    fireEvent.click(screen.getByText('1 collegamento'));
    fireEvent.click(
      screen.getByRole('button', { name: 'Rimuovi il collegamento da Ricevimento a Cottura' }),
    );
    await waitFor(() => {
      expect(corpi.filter((c) => c.k === `PATCH /versioni/${V1}/fasi/${F2}`).at(-1)?.corpo).toEqual(
        { precedenti: [] },
      );
    });
  });

  it('questionario (F-153): fasi proposte per tipologia, modificabili, ed esito', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    await screen.findAllByText('F1 · Ricevimento');
    // Con fasi già presenti il questionario non si propone.
    expect(screen.queryByText('Prepara la bozza con il questionario')).toBeNull();
    cleanup();
    senzaFasi = true;
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    fireEvent.click(await screen.findByText('Prepara la bozza con il questionario'));
    fireEvent.change(screen.getByLabelText('Tipo di attività'), { target: { value: 'negozio' } });
    const fasiGruppo = screen.getByRole('group', { name: 'Fasi di lavoro' });
    expect(within(fasiGruppo).getByLabelText('Cottura')).toHaveProperty('checked', false);
    expect(within(fasiGruppo).getByLabelText('Esposizione e vendita')).toHaveProperty(
      'checked',
      true,
    );
    fireEvent.click(within(fasiGruppo).getByLabelText('Conservazione dei congelati'));
    fireEvent.click(screen.getByLabelText('Affettatrice'));
    fireEvent.change(screen.getByLabelText('Prodotti (facoltativo)'), {
      target: { value: 'Salumi e formaggi' },
    });
    const esitoAxe = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esitoAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Prepara la bozza' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /versioni/${V1}/questionario`)?.corpo).toEqual({
        tipologia: 'negozio',
        fasi: [
          'ricevimento',
          'stoccaggio_ambiente',
          'stoccaggio_refrigerato',
          'esposizione_vendita',
        ],
        attrezzature: ['affettatrice'],
        prodotti: 'Salumi e formaggi',
      });
    });
    expect(
      await screen.findByText(
        'Bozza preparata: 3 fasi nel diagramma. Sezioni compilate: Diagramma di flusso. Sezioni lasciate com’erano perché già scritte: Descrizione dell’attività.',
      ),
    ).toBeDefined();
  });

  it('F-330: descrizione dei prodotti della versione, con le voci da completare', async () => {
    const campi = {
      origineMaterie: null,
      caratteristiche: null,
      trasformazione: null,
      confezionamento: null,
      distribuzione: null,
      criteri: null,
      usoPrevisto: null,
      consumatori: null,
    };
    prodottiVersione = {
      congelati: false,
      prodotti: [
        {
          nome: 'Pane',
          campi: { ...campi, usoPrevisto: 'Consumo tal quale' },
          ingredienti: ['Farina'],
          contiene: ['Cereali contenenti glutine'],
          tracce: [],
          completo: true,
          etichetta: null,
          aggiornatoIl: '2026-12-01T10:00:00.000Z',
        },
        {
          nome: 'Tiramisù',
          campi,
          ingredienti: [],
          contiene: [],
          tracce: [],
          completo: false,
          etichetta: null,
          aggiornatoIl: null,
        },
      ],
    };
    rispondi();
    await apriPagina(`/t/${T}/piano/${P1}`);
    const riquadro = await screen.findByRole('region', { name: 'Descrizione dei prodotti' });
    expect(await within(riquadro).findByText('Pane')).toBeDefined();
    expect(within(riquadro).getByText('Allergeni: Cereali contenenti glutine')).toBeDefined();
    expect(within(riquadro).getByText('Uso previsto: Consumo tal quale')).toBeDefined();
    expect(within(riquadro).getByText('Allergeni: da completare')).toBeDefined();
    expect(within(riquadro).getByText('1 scheda prodotto mai compilata.')).toBeDefined();
    expect(
      within(riquadro).getByText('1 prodotto con dati sugli allergeni incompleti.'),
    ).toBeDefined();
    expect(
      within(riquadro).getByRole('link', { name: 'Apri le ricette e le schede prodotto' }),
    ).toBeDefined();
  });

  it('F-331: scheda completa dalla versione approvata, in sola lettura', async () => {
    prodottiVersione = {
      congelati: true,
      prodotti: [
        {
          nome: 'Pane',
          campi: {
            origineMaterie: 'Farina dal mulino del paese',
            caratteristiche: null,
            trasformazione: 'Cottura in forno',
            confezionamento: null,
            distribuzione: null,
            criteri: null,
            usoPrevisto: 'Consumo tal quale',
            consumatori: 'Tutti',
          },
          ingredienti: ['Farina', 'Acqua'],
          contiene: ['Cereali contenenti glutine'],
          tracce: ['Sesamo'],
          completo: true,
          etichetta: {
            tipoData: 'scadenza',
            giorniDurata: 2,
            conservazione: 'In luogo fresco e asciutto',
            istruzioniUso: null,
          },
          aggiornatoIl: '2026-12-01T10:00:00.000Z',
        },
      ],
    };
    rispondi('gestione', false, 'approvata');
    await apriPagina(`/t/${T}/piano/${P1}`);
    const riquadro = await screen.findByRole('region', { name: 'Descrizione dei prodotti' });
    const apri = await within(riquadro).findByText('Scheda completa di «Pane»');
    const scheda = apri.closest('details') as HTMLDetailsElement;
    expect(scheda.open).toBe(false);
    fireEvent.click(apri);
    expect(scheda.open).toBe(true);
    expect(within(scheda).getByText(/approvata e firmata con questa versione/)).toBeDefined();
    const voce = (nome: string) => within(scheda).getByText(nome).nextElementSibling?.textContent;
    expect(voce('Origine delle materie prime')).toBe('Farina dal mulino del paese');
    expect(voce('Composizione')).toBe('Farina, Acqua');
    expect(voce('Allergeni (Reg. UE 1169/2011, All. II)')).toBe(
      'Cereali contenenti glutine · può contenere tracce di Sesamo',
    );
    expect(voce('Caratteristiche')).toBe('da completare');
    // Conservazione dall'etichetta se la scheda non la scrive, come nel PDF.
    expect(voce('Conservazione e distribuzione')).toBe('In luogo fresco e asciutto');
    expect(voce('Durata (dall’etichetta)')).toBe('2 giorni (da consumarsi entro)');
    expect(voce('Istruzioni per l’uso')).toBe('—');
    expect(voce('Ultima modifica della scheda')).toBe('01/12/2026');
    // Sola lettura: nessun campo modificabile nella scheda.
    expect(within(scheda).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(scheda).queryAllByRole('button')).toHaveLength(0);
    expect(
      within(riquadro).getByRole('link', { name: 'Modifica le schede attuali nelle ricette' }),
    ).toBeDefined();
  });

  it('F-330: versione approvata prima delle schede: lo dice, senza elenco', async () => {
    prodottiVersione = { congelati: true, prodotti: null };
    rispondi('gestione', false, 'approvata');
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(
      await screen.findByText(/approvata prima che il piano includesse le schede dei prodotti/),
    ).toBeDefined();
    expect(screen.getByText(/come erano all’approvazione/)).toBeDefined();
  });

  it('F-332: Dipendente sulla versione in vigore: niente proposte, niente errori', async () => {
    proposteNonTrovate = true;
    rispondi('lettura', false, 'approvata');
    await apriPagina(`/t/${T}/piano/${P1}`);
    expect(await screen.findByRole('heading', { name: 'Descrizione dei prodotti' })).toBeDefined();
    expect(screen.queryByText(/proposte? di aggiornamento/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nuova revisione' })).toBeNull();
  });
});
