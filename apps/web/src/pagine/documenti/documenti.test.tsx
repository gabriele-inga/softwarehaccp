/**
 * Archivio documenti (F-055): nuovo documento con file, versioni, approvazione, categorie.
 * F-263: pagina a card per tipo, elenco del tipo con lo stato nell'URL, strumenti, scadenze.
 */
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

const C1 = 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C2 = 'c20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C3 = 'c30c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C4 = 'c40c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D1 = 'd10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D2 = 'd20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D3 = 'd30c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D4 = 'd40c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F1 = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const categoria = {
  id: C1,
  nome: 'Contratti',
  richiedeApprovazione: false,
  preavvisoScadenzaGiorni: 30,
  visibileDipendenti: false,
  attiva: true,
};
const versione = {
  id: 'e10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  numero: 1,
  fileId: F1,
  nomeFile: 'contratto.pdf',
  note: null,
  caricataDa: { id: me.utente.id, nome: 'Marco' },
  caricataIl: '2026-09-30T10:00:00.000Z',
  stato: 'approvata',
  corrente: true,
  approvataDa: null,
  approvataIl: null,
  notaRifiuto: null,
  firmaId: null,
};
const V2 = 'e20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FIRMA = 'a10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const bozza = {
  ...versione,
  id: V2,
  numero: 2,
  nomeFile: 'contratto-rev2.pdf',
  stato: 'bozza',
  corrente: false,
};
const documento = {
  id: D1,
  sedeId: null,
  categoria: { id: C1, nome: 'Contratti' },
  titolo: 'Contratto disinfestazione',
  descrizione: null,
  scadenza: '2026-10-10',
  statoScadenza: 'in_scadenza',
  stato: 'attivo',
  versioneCorrente: versione,
  modificabile: true,
};
const scadenzeDemo = [
  {
    tipo: 'documento',
    id: D1,
    titolo: 'Contratto disinfestazione',
    sedeId: null,
    scadenza: '2026-10-10',
    stato: 'in_scadenza',
  },
  {
    tipo: 'manutenzione',
    id: 'b9b9c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
    attrezzaturaId: 'a9a9c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
    titolo: 'Forno: Taratura',
    sedeId: S,
    scadenza: '2026-09-20',
    stato: 'scaduto',
  },
];
let corpi: { k: string; corpo: unknown }[] = [];
let richieste: string[] = [];
interface DatiFinti {
  categorie?: unknown[];
  documenti?: unknown[];
  scadenze?: unknown[];
  /** Livello di `export` (i moduli da stampare). */
  esportazione?: string;
}
function rispondi(livello = 'gestione', dati: DatiFinti = {}) {
  const ctx = {
    ...contesto,
    ruolo: 'admin',
    permessi: {
      ...contesto.permessi,
      documenti: { livello, approvazione: true },
      export: { livello: dati.esportazione ?? 'scrittura', approvazione: false },
    },
  };
  // Come l'api: modificabile solo con la scrittura sui documenti.
  const doc = { ...documento, modificabile: livello !== 'lettura' };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const percorso = k.split('?')[0] ?? '';
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /categorie-documento': () => json({ categorie: dati.categorie ?? [categoria] }),
      'POST /categorie-documento': () => json({ ...categoria, id: C2, nome: 'Procedure' }, 201),
      'GET /documenti': () => json({ documenti: dati.documenti ?? [doc] }),
      'GET /scadenze': () => json({ scadenze: dati.scadenze ?? scadenzeDemo }),
      [`GET /documenti/${D1}`]: () =>
        json({ documento: doc, versioni: [bozza, versione], approvabile: livello === 'gestione' }),
      'POST /file/upload-url': () =>
        json(
          {
            fileId: F1,
            url: 'http://storage.test/put',
            headers: {},
            scadeIl: new Date().toISOString(),
          },
          201,
        ),
      'PUT http://storage.test/put': () => new Response(null, { status: 200 }),
      [`POST /file/${F1}/conferma`]: () =>
        json({
          id: F1,
          sedeId: null,
          funzionalita: 'documenti',
          nome: 'contratto.pdf',
          mime: 'application/pdf',
          dimensione: 4,
          sha256: 'a'.repeat(64),
          caricatoIl: new Date().toISOString(),
        }),
      [`GET /file/${F1}/download`]: () =>
        json({ url: 'http://storage.test/contratto.pdf', scadeIl: new Date().toISOString() }),
      'POST /documenti': () => json(documento, 201),
      [`POST /documenti/${D1}/versioni`]: () =>
        json({ ...versione, id: 'e30c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', numero: 3 }, 201),
      'POST /firme': () =>
        json(
          {
            id: FIRMA,
            entitaTipo: 'documento_versione',
            entitaId: V2,
            azione: 'rifiuta',
            utente: { id: me.utente.id, nome: 'Giulia' },
            firmataIl: '2026-09-30T10:00:00.000Z',
            metodo: 'conferma_autenticata',
            hashContenuto: 'a'.repeat(64),
            immagineFileId: null,
          },
          201,
        ),
      [`POST /documenti/${D1}/versioni/${V2}/esito`]: () =>
        json({ ...bozza, stato: 'rifiutata', notaRifiuto: 'Incompleta', firmaId: FIRMA }),
    };
    const g = mappa[k] ?? mappa[percorso];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  richieste = [];
});

describe('documenti', () => {
  it('card dei tipi e scadenze; elenco del tipo con filtri; dettaglio con download', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/documenti`);
    const rinnovi = await screen.findByRole('region', { name: 'In scadenza o scaduti' });
    const riga = (await within(rinnovi).findByText('Contratto disinfestazione')).closest('a');
    expect(riga?.getAttribute('href')).toBe(`/t/${T}/documenti/${D1}`);
    expect(within(rinnovi).getByText('scade il 10/10/2026')).toBeDefined();
    // F-157: anche le manutenzioni, con il link alla scheda dell'attrezzatura.
    const forno = within(rinnovi).getByText('Forno: Taratura').closest('a');
    expect(forno?.getAttribute('href')).toBe(
      `/t/${T}/attrezzature/${S}/a9a9c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
    );
    expect(within(forno as HTMLElement).getByText('Manutenzione')).toBeDefined();
    expect(within(forno as HTMLElement).getByText('scaduto il 20/09/2026')).toBeDefined();
    // Nella vista a card non ci sono i filtri: l'elenco si apre da una card.
    expect(screen.queryByLabelText('Cerca per titolo')).toBeNull();
    expect(screen.queryByLabelText('Scadenza')).toBeNull();
    const esitoCard = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esitoCard.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(await screen.findByRole('link', { name: /^Tutti i documenti/ }));
    // Prima il titolo dell'elenco: la stessa riga «Apri …» c'è anche tra gli ultimi caricati.
    await screen.findByRole('heading', { level: 1, name: 'Tutti i documenti' });
    const voce = screen.getByRole('link', { name: 'Apri Contratto disinfestazione' });
    expect(within(voce).getByText('in scadenza il 10/10/2026')).toBeDefined();
    expect(within(voce).getByText('Contratti')).toBeDefined();
    expect(within(voce).getByText('Tutta l’azienda')).toBeDefined();
    expect(within(voce).getByText('Versione 1')).toBeDefined();
    // Le scadenze stanno nella vista a card, non due volte.
    expect(screen.queryByRole('region', { name: 'In scadenza o scaduti' })).toBeNull();

    // Nei test valgono le forme del telefono: i filtri stanno dietro «Filtri» (F-270).
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: 'scaduto' } });
    fireEvent.click(screen.getByLabelText('Solo documenti aziendali'));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({
        tipo: 'tutti',
        scadenza: 'scaduto',
        aziendali: true,
      });
    });
    expect(await screen.findByText('Nessun documento con questi filtri.')).toBeDefined();
    expect(screen.getByText('0 su 1 documento')).toBeDefined();
    // I filtri lavorano sull'elenco già arrivato: una sola richiesta, senza filtri di ricerca.
    expect(richieste.filter((r) => r.startsWith('GET /documenti'))).toEqual([
      `GET /documenti?sede=${S}`,
    ]);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: 'in_scadenza' } });
    fireEvent.click(await screen.findByRole('link', { name: 'Apri Contratto disinfestazione' }));
    // F-237: il file si apre nel visualizzatore; nessun URL firmato chiesto prima.
    expect(await screen.findByRole('button', { name: 'Apri contratto.pdf' })).toBeDefined();
    expect(richieste.some((r) => r.includes('/download'))).toBe(false);
  });

  it('nuovo documento aziendale con file; categorie gestite in "Altro"', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/nuovo`);
    fireEvent.click(await screen.findByRole('button', { name: 'Salva il documento' }));
    expect((await screen.findAllByText('Campo obbligatorio')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText('Titolo'), {
      target: { value: 'Contratto disinfestazione' },
    });
    fireEvent.change(await screen.findByLabelText('Categoria'), { target: { value: C1 } });
    fireEvent.change(screen.getByLabelText('Scadenza (facoltativa)'), {
      target: { value: '2026-10-10' },
    });
    fireEvent.change(screen.getByLabelText('File (PDF o immagine)'), {
      target: { files: [new File(['%PDF'], 'contratto.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva il documento' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contratto disinfestazione' }),
    ).toBeDefined();
    expect(corpi.find((c) => c.k === 'POST /documenti')?.corpo).toEqual({
      id: expect.any(String) as string,
      titolo: 'Contratto disinfestazione',
      categoriaId: C1,
      sedeId: null,
      scadenza: '2026-10-10',
      note: null,
      fileId: F1,
    });
    cleanup();
    await apriPagina(`/t/${T}/altro`);
    fireEvent.click(await screen.findByRole('link', { name: 'Categorie dei documenti' }));
    expect(await screen.findByText(/avviso 30 giorni prima/)).toBeDefined();
    // F-270: il modulo si apre da «Nuova categoria».
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova categoria' }));
    const nuova = await screen.findByRole('form', { name: 'Nuova categoria' });
    fireEvent.change(within(nuova).getByLabelText('Nome'), { target: { value: 'Procedure' } });
    fireEvent.click(within(nuova).getByLabelText('Visibile ai dipendenti'));
    fireEvent.click(within(nuova).getByRole('button', { name: 'Salva la categoria' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /categorie-documento')?.corpo).toEqual({
        nome: 'Procedure',
        preavvisoScadenzaGiorni: null,
        richiedeApprovazione: false,
        visibileDipendenti: true,
        attiva: true,
      });
    });
    expect(await screen.findByText('Categoria Procedure salvata.')).toBeDefined();
  });

  it('file di un tipo non ammesso: messaggio sul campo e nessun caricamento (collaudo M-11)', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/nuovo`);
    fireEvent.change(screen.getByLabelText('Titolo'), { target: { value: 'Appunti' } });
    fireEvent.change(await screen.findByLabelText('Categoria'), { target: { value: C1 } });
    const file = screen.getByLabelText('File (PDF o immagine)');
    // Stessi tipi ammessi dall'api, Word compreso nell'archivio documenti (F-174).
    expect(file.getAttribute('accept')).toContain('application/msword');
    fireEvent.change(file, {
      target: { files: [new File(['ciao'], 'appunti.txt', { type: 'text/plain' })] },
    });
    expect(await screen.findByText(/Questo tipo di file non si può caricare/)).toBeDefined();
    expect(file.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Salva il documento' }));
    await new Promise((r) => setTimeout(r, 50));
    expect(richieste.filter((k) => k === 'POST /file/upload-url')).toEqual([]);
    expect(richieste.filter((k) => k === 'POST /documenti')).toEqual([]);
  });

  it('solo lettura: nessuna azione di scrittura nelle card né nell’elenco', async () => {
    rispondi('lettura', {
      categorie: [categoria, { ...categoria, id: C2, nome: 'Procedure' }],
    });
    await apriPagina(`/t/${T}/documenti`);
    const tipi = await screen.findByRole('region', { name: 'Per tipo' });
    const vuota = (
      await within(tipi).findByRole('link', { name: 'Procedure: Nessun documento' })
    ).closest('li') as HTMLElement;
    expect(within(vuota).queryByText('Carica il primo')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nuovo documento' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Scrivi un documento' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Categorie dei documenti' })).toBeNull();
    // Gli strumenti di consultazione restano.
    const strumenti = screen.getByRole('region', { name: 'Strumenti' });
    expect(within(strumenti).getByRole('link', { name: 'Manuale HACCP' })).toBeDefined();
    expect(within(strumenti).getByRole('link', { name: 'Modelli di documento' })).toBeDefined();

    fireEvent.click(within(tipi).getByRole('link', { name: 'Procedure: Nessun documento' }));
    expect(await screen.findByText('Ancora nessun documento di questo tipo.')).toBeDefined();
    expect(screen.queryByText(/Per caricare il primo/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nuovo documento' })).toBeNull();
  });

  it('nuova versione (F-056): file obbligatorio, note e nuova scadenza', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${D1}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Carica una nuova versione' }));
    const sezione = screen.getByRole('dialog', { name: 'Carica una nuova versione' });
    expect(within(sezione).getByText(/non vengono mai eliminate/)).toBeDefined();
    fireEvent.click(within(sezione).getByRole('button', { name: 'Salva la nuova versione' }));
    expect(await within(sezione).findByText('Campo obbligatorio')).toBeDefined();
    fireEvent.change(within(sezione).getByLabelText('File (PDF o immagine)'), {
      target: { files: [new File(['%PDF'], 'contratto-2027.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.change(within(sezione).getByLabelText('Nuova scadenza (facoltativa)'), {
      target: { value: '2027-10-10' },
    });
    fireEvent.change(within(sezione).getByLabelText('Note (facoltative)'), {
      target: { value: 'Rinnovo annuale' },
    });
    fireEvent.click(within(sezione).getByRole('button', { name: 'Salva la nuova versione' }));
    expect(await screen.findByText('Nuova versione salvata.')).toBeDefined();
    expect(corpi.find((c) => c.k === `POST /documenti/${D1}/versioni`)?.corpo).toEqual({
      id: expect.any(String) as string,
      note: 'Rinnovo annuale',
      scadenza: '2027-10-10',
      fileId: F1,
    });
  });

  it('solo lettura: nel dettaglio nessuna nuova versione', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/documenti/${D1}`);
    await screen.findByRole('button', { name: 'Apri contratto.pdf' });
    expect(screen.queryByRole('button', { name: 'Carica una nuova versione' })).toBeNull();
  });

  it('approvazione (F-058): rifiuto con nota obbligatoria e firma', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${D1}`);
    expect(await screen.findByText('Versione 2 · in attesa di approvazione')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Rifiuta' }));
    const continua = screen.getByRole('button', { name: 'Continua con la firma' });
    expect((continua as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivo del rifiuto'), {
      target: { value: 'Incompleta' },
    });
    fireEvent.click(continua);
    expect(
      await screen.findByText(/Rifiuti la versione 2 di “Contratto disinfestazione”/),
    ).toBeDefined();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Firma' }));
    await waitFor(() => {
      expect(
        corpi.find((c) => c.k === `POST /documenti/${D1}/versioni/${V2}/esito`)?.corpo,
      ).toEqual({ esito: 'rifiutata', firmaId: FIRMA, nota: 'Incompleta' });
    });
    expect(corpi.find((c) => c.k === 'POST /firme')?.corpo).toMatchObject({
      entitaTipo: 'documento_versione',
      entitaId: V2,
      azione: 'rifiuta',
    });
  });

  it('senza flag A nessun pulsante di approvazione', async () => {
    rispondi('scrittura');
    await apriPagina(`/t/${T}/documenti/${D1}`);
    await screen.findByText('Versione 2 · in attesa di approvazione');
    expect(screen.queryByRole('button', { name: 'Approva' })).toBeNull();
  });
});

describe('documenti a card per tipo (F-263)', () => {
  const scaduto = {
    ...documento,
    id: D2,
    titolo: 'Contratto analisi acqua',
    scadenza: '2026-09-01',
    statoScadenza: 'scaduto',
  };
  const procedura = {
    ...documento,
    id: D3,
    sedeId: S,
    categoria: { id: C2, nome: 'Procedure' },
    titolo: 'Pulizia del banco',
    scadenza: null,
    statoScadenza: 'nessuna',
    versioneCorrente: { ...versione, numero: 3, caricataIl: '2026-10-02T08:00:00.000Z' },
  };
  const inBozza = {
    ...documento,
    id: D4,
    categoria: { id: C2, nome: 'Procedure' },
    titolo: 'Lavaggio delle mani',
    scadenza: null,
    statoScadenza: 'nessuna',
    versioneCorrente: null,
  };
  const categorie = [
    categoria,
    { ...categoria, id: C2, nome: 'Procedure' },
    { ...categoria, id: C3, nome: 'Analisi di laboratorio' },
    { ...categoria, id: C4, nome: 'Vecchie carte', attiva: false },
  ];
  const documenti = [documento, scaduto, procedura, inBozza];

  it('una card per tipo con il numero di documenti e le etichette di scadenza', async () => {
    rispondi('gestione', { categorie, documenti });
    await apriPagina(`/t/${T}/documenti`);
    const tipi = await screen.findByRole('region', { name: 'Per tipo' });
    const card = async (nome: string) =>
      (await within(tipi).findByRole('link', { name: nome })).closest('li') as HTMLElement;

    // La prima card è «Tutti i documenti».
    const tutti = await card('Tutti i documenti: 4 documenti, 1 scaduto, 1 in scadenza');
    expect(tutti).toBe(within(tipi).getAllByRole('listitem')[0]);
    expect(within(tutti).getByRole('link').getAttribute('href')).toBe(
      `/t/${T}/documenti?tipo=tutti`,
    );

    const contratti = await card('Contratti: 2 documenti, 1 scaduto, 1 in scadenza');
    expect(contratti.dataset['tipo']).toBe('contratto');
    expect(within(contratti).getByText('2 documenti')).toBeDefined();
    // Stato mai affidato al solo colore: simbolo e testo.
    const etichetta = within(contratti).getByText('1 scaduto').closest('[data-stato]');
    expect(etichetta?.getAttribute('data-stato')).toBe('critico');
    expect(etichetta?.textContent).toBe('✕1 scaduto');
    expect(within(contratti).getByText('1 in scadenza').closest('[data-stato]')?.textContent).toBe(
      '!1 in scadenza',
    );
    expect(within(contratti).getByRole('link').getAttribute('href')).toBe(
      `/t/${T}/documenti?tipo=${C1}`,
    );

    const procedure = await card('Procedure: 2 documenti');
    expect(procedure.dataset['tipo']).toBe('procedura');
    expect(procedure.querySelector('[data-stato]')).toBeNull();

    // Tipo senza documenti: visibile, attenuato, con l'invito a caricare per chi scrive.
    const analisi = await card('Analisi di laboratorio: Nessun documento');
    expect(analisi.dataset['tipo']).toBe('analisi');
    expect(analisi.hasAttribute('data-vuoto')).toBe(true);
    expect(within(analisi).getByText('Carica il primo')).toBeDefined();
    // La categoria disattivata e vuota non ha una card.
    expect(within(tipi).queryByText('Vecchie carte')).toBeNull();
    expect(within(tipi).getAllByRole('heading', { level: 3 })).toHaveLength(4);

    // Riga di contesto: sede, documenti e quanti sono da rinnovare.
    expect(screen.getByText('Via Roma 1 · 4 documenti · 2 da rinnovare')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Categorie dei documenti' })).toBeDefined();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('strumenti come card con i nomi di sempre, ognuno una volta sola', async () => {
    rispondi('gestione', { categorie, documenti });
    await apriPagina(`/t/${T}/documenti`);
    const strumenti = await screen.findByRole('region', { name: 'Strumenti' });
    const attesi = [
      ['Manuale HACCP', `/t/${T}/documenti/manuale`],
      ['Modelli di documento', `/t/${T}/documenti/modelli`],
      ['Moduli da stampare', `/t/${T}/moduli`],
      ['Scrivi un documento', `/t/${T}/documenti/scrivi`],
    ] as const;
    expect(within(strumenti).getAllByRole('link')).toHaveLength(attesi.length);
    const main = screen.getByRole('main');
    for (const [nome, href] of attesi) {
      // Un solo collegamento con quel nome in tutto il contenuto (gli E2E lo cercano così).
      const link = within(main).getByRole('link', { name: nome });
      expect(link.getAttribute('href')).toBe(href);
      expect(strumenti.contains(link)).toBe(true);
    }
    expect(within(main).getAllByRole('link', { name: 'Nuovo documento' })).toHaveLength(1);
    cleanup();

    // Chi non può esportare non vede i moduli da stampare (come nel menu).
    rispondi('gestione', { categorie, documenti, esportazione: 'lettura' });
    await apriPagina(`/t/${T}/documenti`);
    const senza = await screen.findByRole('region', { name: 'Strumenti' });
    expect(within(senza).queryByRole('link', { name: 'Moduli da stampare' })).toBeNull();
    expect(within(senza).getByRole('link', { name: 'Scrivi un documento' })).toBeDefined();
  });

  it('ultimi caricati: dalla versione in vigore più recente, senza chi attende l’approvazione', async () => {
    rispondi('gestione', { categorie, documenti });
    await apriPagina(`/t/${T}/documenti`);
    const recenti = await screen.findByRole('region', { name: 'Ultimi caricati' });
    const righe = within(recenti).getAllByRole('link');
    expect(righe.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Apri Pulizia del banco',
      'Apri Contratto disinfestazione',
      'Apri Contratto analisi acqua',
    ]);
    expect(within(righe[0] as HTMLElement).getByText('02/10/2026 · Marco')).toBeDefined();
    expect(within(righe[0] as HTMLElement).getByText('Via Roma 1')).toBeDefined();
    // La riga è descritta dai suoi dettagli anche per chi non la vede.
    const descritta = document.getElementById(righe[1]?.getAttribute('aria-describedby') ?? '');
    expect(descritta?.textContent).toContain('in scadenza il 10/10/2026');
  });

  it('il tipo aperto e i filtri stanno nell’URL: ricaricando si resta lì', async () => {
    rispondi('gestione', { categorie, documenti });
    const { router } = await apriPagina(`/t/${T}/documenti?tipo=${C1}&scadenza=in_scadenza`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Contratti' })).toBeDefined();
    expect(await screen.findByText('1 su 2 documenti')).toBeDefined();
    const percorso = screen.getByRole('navigation', { name: 'Percorso' });
    expect(within(percorso).getByRole('link', { name: 'Documenti' }).getAttribute('href')).toBe(
      `/t/${T}/documenti`,
    );
    expect(within(percorso).getByText('Contratti').getAttribute('aria-current')).toBe('page');
    // I campi partono dall'URL e l'elenco è già filtrato. Il tipo non conta tra i filtri attivi.
    fireEvent.click(screen.getByRole('button', { name: 'Filtri, 1 attivo' }));
    expect((screen.getByLabelText('Scadenza') as HTMLSelectElement).value).toBe('in_scadenza');
    expect((screen.getByLabelText('Categoria') as HTMLSelectElement).value).toBe(C1);
    const elenco = () =>
      screen.queryAllByRole('link', { name: /^Apri / }).map((r) => r.getAttribute('aria-label'));
    expect(elenco()).toEqual(['Apri Contratto disinfestazione']);

    // Ricerca per titolo, senza badare a maiuscole e accenti.
    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Cerca per titolo'), { target: { value: ' ACQUA ' } });
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tipo: C1, q: 'ACQUA' });
    });
    await waitFor(() => {
      expect(elenco()).toEqual(['Apri Contratto analisi acqua']);
    });

    // Nel campo il testo resta com'è scritto; svuotandolo torna l'elenco intero.
    const cerca = screen.getByLabelText<HTMLInputElement>('Cerca per titolo');
    expect(cerca.value).toBe(' ACQUA ');
    fireEvent.change(cerca, { target: { value: '' } });
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tipo: C1 });
    });
    await waitFor(() => {
      expect(elenco()).toHaveLength(2);
    });
    expect(screen.getByText('2 documenti · 1 scaduto · 1 in scadenza')).toBeDefined();

    // «Togli i filtri» toglie la scadenza e resta nel tipo aperto.
    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: 'scaduto' } });
    await waitFor(() => {
      expect(elenco()).toHaveLength(1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tipo: C1 });
    });

    // Cambio del tipo dall'elenco: cambiano titolo e documenti.
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: C2 } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Procedure' })).toBeDefined();
    expect(router.state.location.search).toEqual({ tipo: C2 });
    const bozza = screen.getByRole('link', { name: 'Apri Lavaggio delle mani' });
    expect(within(bozza).getByText('in approvazione')).toBeDefined();
    // Nell'elenco di un solo tipo la colonna del tipo non serve.
    expect(within(bozza).queryByText('Procedure')).toBeNull();

    // Ritorno a tutti i tipi.
    fireEvent.click(screen.getByRole('link', { name: 'Torna a tutti i tipi' }));
    expect(await screen.findByRole('region', { name: 'Per tipo' })).toBeDefined();
    expect(router.state.location.search).toEqual({});
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('F-270: «Nuovo documento» è un pannello sopra il tipo aperto, già scelto come categoria', async () => {
    rispondi('gestione', { categorie, documenti });
    const { router } = await apriPagina(`/t/${T}/documenti?tipo=${C1}`);
    await screen.findByRole('heading', { level: 1, name: 'Contratti' });
    fireEvent.click(await screen.findByRole('link', { name: 'Nuovo documento' }));
    const pannello = await screen.findByRole('dialog', { name: 'Nuovo documento' });
    await waitFor(() => {
      expect(within(pannello).getByLabelText<HTMLSelectElement>('Categoria').value).toBe(C1);
    });
    // Chiudendo si resta nel tipo da cui si era partiti.
    fireEvent.click(within(pannello).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tipo: C1 });
    });
    expect(screen.queryByRole('dialog', { name: 'Nuovo documento' })).toBeNull();
  });

  it('archivio vuoto: illustrazione e invito a chi scrive, solo testo a chi legge', async () => {
    rispondi('scrittura', { categorie, documenti: [], scadenze: [] });
    await apriPagina(`/t/${T}/documenti`);
    const vuoto = await screen.findByRole('region', { name: 'L’archivio è ancora vuoto' });
    expect(vuoto.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(
      within(vuoto).getByRole('link', { name: 'Carica il primo documento' }).getAttribute('href'),
    ).toBe(`/t/${T}/documenti/nuovo`);
    expect(
      within(vuoto).getByRole('link', { name: 'Parti dal manuale' }).getAttribute('href'),
    ).toBe(`/t/${T}/documenti/manuale`);
    // Niente card dei tipi né «Ultimi caricati»; le scadenze dicono che non c'è nulla.
    expect(screen.queryByRole('region', { name: 'Per tipo' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Ultimi caricati' })).toBeNull();
    expect(screen.getByText('Via Roma 1 · Nessun documento')).toBeDefined();
    expect(await screen.findByText(/Niente in scadenza/)).toBeDefined();
    cleanup();

    rispondi('lettura', { categorie, documenti: [], scadenze: [] });
    await apriPagina(`/t/${T}/documenti`);
    const lettura = await screen.findByRole('region', { name: 'L’archivio è ancora vuoto' });
    expect(
      within(lettura).getByText('Non ci sono ancora documenti per questa sede.'),
    ).toBeDefined();
    expect(within(lettura).queryByRole('link')).toBeNull();
  });

  it('caricamento: sagome al posto delle card finché i documenti non arrivano', async () => {
    rispondi('gestione', { categorie, documenti });
    const vera = fetchFinto.getMockImplementation();
    let sblocca: () => void = () => undefined;
    const attesa = new Promise<void>((risolvi) => {
      sblocca = risolvi;
    });
    fetchFinto.mockImplementation(async (url, init) => {
      if (/\/documenti(\?|$)/.test(String(url))) await attesa;
      if (!vera) throw new TypeError('fetch non preparata');
      return vera(url, init);
    });
    await apriPagina(`/t/${T}/documenti`);
    // Il titolo c'è subito; al posto delle card le sagome, annunciate come caricamento.
    const tipi = screen.getByRole('region', { name: 'Per tipo' });
    const griglia = within(tipi).getByRole('list');
    expect(griglia.getAttribute('aria-busy')).toBe('true');
    expect(griglia.querySelectorAll('[data-scheletro]').length).toBeGreaterThan(0);
    expect(within(griglia).getByText('Caricamento…')).toBeDefined();
    expect(within(tipi).queryByRole('link')).toBeNull();
    sblocca();
    expect(await within(tipi).findByRole('link', { name: /^Tutti i documenti: 4/ })).toBeDefined();
    expect(tipi.querySelector('[data-scheletro]')).toBeNull();
  });

  it('errore dell’elenco: avviso al posto delle card, gli strumenti restano', async () => {
    rispondi('gestione', { categorie, documenti });
    const vera = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) => {
      if (/\/documenti(\?|$)/.test(String(url)))
        // Un 4xx non viene ritentato: l'avviso compare subito.
        return Promise.resolve(
          json({ errore: { codice: 'PERMESSO_NEGATO', messaggio: 'Non hai il permesso' } }, 403),
        );
      if (!vera) return Promise.reject(new TypeError('fetch non preparata'));
      return vera(url, init);
    });
    await apriPagina(`/t/${T}/documenti`);
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Per tipo' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Strumenti' })).toBeDefined();
  });

  it('scadenze lunghe: le prime righe e «Mostra tutte»', async () => {
    const scadenze = Array.from({ length: 8 }, (_, i) => ({
      tipo: 'documento',
      id: `d${String(i)}0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
      titolo: `Attestato ${String(i + 1)}`,
      sedeId: null,
      scadenza: `2026-10-1${String(i)}`,
      stato: 'in_scadenza',
    }));
    rispondi('gestione', { categorie, documenti, scadenze });
    await apriPagina(`/t/${T}/documenti`);
    const rinnovi = await screen.findByRole('region', { name: 'In scadenza o scaduti' });
    const mostra = await within(rinnovi).findByRole('button', { name: 'Mostra tutte (8)' });
    expect(mostra.getAttribute('aria-expanded')).toBe('false');
    expect(within(rinnovi).getAllByRole('listitem')).toHaveLength(5);
    fireEvent.click(mostra);
    expect(within(rinnovi).getAllByRole('listitem')).toHaveLength(8);
    const meno = within(rinnovi).getByRole('button', { name: 'Mostra meno' });
    expect(meno.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(meno.getAttribute('aria-controls') ?? '')).toBe(
      within(rinnovi).getByRole('list'),
    );
    cleanup();

    // Con una sola riga in più si vedono tutte: niente pulsante per scoprirne una.
    rispondi('gestione', { categorie, documenti, scadenze: scadenze.slice(0, 6) });
    await apriPagina(`/t/${T}/documenti`);
    const corto = await screen.findByRole('region', { name: 'In scadenza o scaduti' });
    await within(corto).findByText('Attestato 6');
    expect(within(corto).getAllByRole('listitem')).toHaveLength(6);
    expect(within(corto).queryByRole('button')).toBeNull();
  });
});
