/** Documenti scritti nel software (F-238): editor a blocchi, bozza automatica, versione Word. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import mammoth from 'mammoth';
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
const D1 = 'd10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F1 = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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

const V3 = 'e30c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const testoSalvato = {
  documentoId: D1,
  contenuto: { blocchi: [{ tipo: 'titolo', livello: 1, testo: 'Scopo' }] },
  bozza: null,
  bozzaIl: null,
  versioneId: versione.id,
  aggiornatoIl: '2026-12-01T10:00:00.000Z',
};

let corpi: { k: string; corpo: unknown }[] = [];
let caricato: Blob | null = null;
function rispondi(livello = 'gestione', extra: Record<string, () => Response> = {}) {
  const ctx = {
    ...contesto,
    ruolo: 'admin',
    permessi: { ...contesto.permessi, documenti: { livello, approvazione: true } },
  };
  const doc = { ...documento, modificabile: livello !== 'lettura' };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    if (k === 'PUT http://storage.test/put') caricato = init?.body as Blob;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /documenti/${D1}`]: () =>
        json({ documento: doc, versioni: [versione], approvabile: true }),
      [`GET /documenti/${D1}/testo`]: () => json(testoSalvato),
      [`PUT /documenti/${D1}/testo/bozza`]: () =>
        json({ ...testoSalvato, bozza: { blocchi: [] }, bozzaIl: '2026-12-12T09:30:00.000Z' }),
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
          nome: 'x.docx',
          mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          dimensione: 4,
          sha256: 'a'.repeat(64),
          caricatoIl: new Date().toISOString(),
        }),
      [`POST /documenti/${D1}/versioni`]: () => json({ ...versione, id: V3, numero: 2 }, 201),
      [`PUT /documenti/${D1}/testo`]: () => json({ ...testoSalvato, versioneId: V3 }),
      ...extra,
    };
    const g = mappa[k];
    if (g) return Promise.resolve(g());
    return Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  caricato = null;
});

describe('documenti scritti nel software', () => {
  it('modifica a blocchi, bozza automatica e nuova versione con il file Word', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${D1}/testo`);
    const editor = await screen.findByRole('region', { name: 'Contenuto' });
    expect(within(editor).getByDisplayValue('Scopo')).toBeDefined();

    // Paragrafo con grassetto ed elenco numerato.
    fireEvent.click(within(editor).getByRole('button', { name: 'Paragrafo' }));
    fireEvent.change(within(editor).getAllByLabelText('Testo').at(-1) as HTMLElement, {
      target: { value: 'Pulire **sempre** i piani' },
    });
    fireEvent.click(within(editor).getByRole('button', { name: 'Elenco' }));
    fireEvent.click(within(editor).getByRole('checkbox', { name: 'Elenco numerato' }));
    fireEvent.change(within(editor).getByLabelText('Voce 1'), { target: { value: 'Sgrassare' } });
    // Anteprima con il grassetto (testo protetto da React).
    const anteprima = screen.getByRole('region', { name: 'Anteprima' });
    expect(within(anteprima).getByText('sempre').tagName).toBe('STRONG');
    expect(within(anteprima).getByRole('list').tagName).toBe('OL');
    // Spostamento: l'elenco sale sopra il paragrafo.
    fireEvent.click(within(editor).getByRole('button', { name: 'Sposta su (3)' }));
    expect(within(editor).getByRole('heading', { name: 'Blocco 2: Elenco' })).toBeDefined();

    // Bozza salvata in automatico dopo la pausa.
    await waitFor(
      () => {
        expect(corpi.some((c) => c.k === `PUT /documenti/${D1}/testo/bozza`)).toBe(true);
      },
      { timeout: 4000 },
    );
    expect(await screen.findByText(/Bozza salvata alle \d{2}:\d{2}/)).toBeDefined();

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Salvataggio: file Word leggibile, versione e contenuto della versione.
    fireEvent.click(screen.getByRole('button', { name: 'Salva come nuova versione' }));
    await waitFor(() => {
      expect(corpi.some((c) => c.k === `PUT /documenti/${D1}/testo`)).toBe(true);
    });
    expect(corpi.find((c) => c.k === `PUT /documenti/${D1}/testo`)?.corpo).toMatchObject({
      versioneId: V3,
      contenuto: {
        blocchi: [
          { tipo: 'titolo', testo: 'Scopo' },
          { tipo: 'elenco', numerato: true, voci: ['Sgrassare'] },
          { tipo: 'paragrafo', testo: 'Pulire **sempre** i piani' },
        ],
      },
    });
    expect(corpi.find((c) => c.k === 'POST /file/upload-url')?.corpo).toMatchObject({
      nome: 'Contratto disinfestazione.docx',
      funzionalita: 'documenti',
    });
    const dati = Buffer.from(await (caricato as unknown as Blob).arrayBuffer());
    const word = await mammoth.convertToHtml({ buffer: dati });
    expect(word.value).toContain('<strong>sempre</strong>');
    expect(word.value).toContain('Sgrassare');
    expect(word.value).toContain('Contratto disinfestazione');
  }, 15000);

  it('in sola lettura niente editor né salvataggio, la stampa resta', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/documenti/${D1}/testo`);
    expect(await screen.findByText('Puoi leggere il testo ma non modificarlo.')).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Contenuto' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Salva come nuova versione' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Stampa' })).toBeDefined();
  });

  it('F-270: un blocco nuovo va dopo quello in cui si scrive e prende il focus', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${D1}/testo`);
    const editor = await screen.findByRole('region', { name: 'Contenuto' });
    const barra = within(editor).getByRole('group', { name: 'Aggiungi un blocco' });
    const aggiungi = (nome: string) => {
      fireEvent.click(within(barra).getByRole('button', { name: nome }));
    };
    const blocchi = () =>
      within(editor)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent);
    // Nessun blocco toccato: in fondo.
    aggiungi('Paragrafo');
    expect(blocchi()).toEqual(['Blocco 1: Titolo', 'Blocco 2: Paragrafo']);
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
    // Si torna a scrivere nel primo: l'elenco va tra i due.
    within(editor).getByDisplayValue('Scopo').focus();
    aggiungi('Elenco');
    expect(blocchi()).toEqual(['Blocco 1: Titolo', 'Blocco 2: Elenco', 'Blocco 3: Paragrafo']);
    expect(document.activeElement).toBe(within(editor).getByLabelText('Voce 1'));
    // La spiegazione di ogni pulsante è anche la sua descrizione.
    const tabella = within(barra).getByRole('button', { name: 'Tabella' });
    expect(
      document.getElementById(tabella.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe('Righe e colonne; la prima riga è l’intestazione.');
  });

  it('F-270: in stampa nessun contenitore nasconde o taglia l’anteprima', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${D1}/testo`);
    const foglio = (await screen.findByRole('region', { name: 'Anteprima' })).querySelector(
      '.print\\:absolute',
    );
    if (!foglio) throw new Error('anteprima senza le classi di stampa');
    expect(foglio.classList.contains('print:visible')).toBe(true);
    for (let el = foglio.parentElement; el; el = el.parentElement) {
      const classi = [...el.classList];
      expect(classi).not.toContain('print:hidden');
      // Un antenato fermo, che scorre o con lo sfondo sfocato sposterebbe il foglio.
      if (classi.some((c) => /sticky|overflow-|^relative$|^vetro|@container/.test(c)))
        expect(classi.some((c) => c === 'print:contents' || c === 'shadow-scheda')).toBe(true);
    }
  });
});

// F-251: modello di documento come punto di partenza del testo.
const modello = {
  id: 'procedura-operativa',
  origine: 'piattaforma',
  daModello: null,
  titolo: 'Procedura operativa (esempio)',
  descrizione: null,
  categoriaId: C1,
  categoriaSuggerita: 'Procedure',
  attivo: true,
  sezioni: [
    {
      titolo: 'Responsabilità',
      testo: 'Chi fa che cosa.',
      campi: [
        {
          id: 'resp',
          etichetta: 'Ruoli',
          tipo: 'tabella',
          obbligatorio: false,
          colonne: ['Ruolo', 'Compito'],
        },
        { id: 'data', etichetta: 'Data di emissione', tipo: 'data', obbligatorio: false },
      ],
    },
  ],
};
const conModello = {
  'GET /modelli-documento/procedura-operativa': () => json(modello),
  'GET /categorie-documento': () =>
    json({
      categorie: [
        {
          id: C1,
          nome: 'Procedure',
          richiedeApprovazione: false,
          preavvisoScadenzaGiorni: null,
          visibileDipendenti: true,
          attiva: true,
        },
      ],
    }),
};

describe('testo da un modello di documento (F-251)', () => {
  it('documento senza testo: parte dal modello e la bozza si salva subito', async () => {
    rispondi('gestione', {
      ...conModello,
      [`GET /documenti/${D1}/testo`]: () => json({ codice: 'NON_TROVATO', messaggio: 'x' }, 404),
    });
    await apriPagina(`/t/${T}/documenti/${D1}/testo?modello=procedura-operativa`);
    const editor = await screen.findByRole('region', { name: 'Contenuto' });
    expect(within(editor).getByDisplayValue('Responsabilità')).toBeDefined();
    expect(within(editor).getByDisplayValue(/^\*\*Data di emissione:\*\*/)).toBeDefined();
    expect(within(editor).getByDisplayValue('Compito')).toBeDefined();
    expect(
      screen.getByText(/Il testo parte dal modello «Procedura operativa \(esempio\)»/),
    ).toBeDefined();
    await waitFor(
      () => {
        expect(corpi.some((c) => c.k === `PUT /documenti/${D1}/testo/bozza`)).toBe(true);
      },
      { timeout: 4000 },
    );
    expect(
      (
        corpi.find((c) => c.k === `PUT /documenti/${D1}/testo/bozza`)?.corpo as {
          contenuto: { blocchi: unknown[] };
        }
      ).contenuto.blocchi[0],
    ).toEqual({ tipo: 'titolo', livello: 2, testo: 'Responsabilità' });
  });

  it('documento con un testo: il modello non lo sovrascrive', async () => {
    rispondi('gestione', conModello);
    await apriPagina(`/t/${T}/documenti/${D1}/testo?modello=procedura-operativa`);
    const editor = await screen.findByRole('region', { name: 'Contenuto' });
    expect(within(editor).getByDisplayValue('Scopo')).toBeDefined();
    expect(within(editor).queryByDisplayValue('Responsabilità')).toBeNull();
    expect(screen.getByText(/il modello non è stato applicato/)).toBeDefined();
  });

  it('nuovo documento dal modello: titolo, categoria e sezioni già pronti', async () => {
    rispondi('gestione', conModello);
    await apriPagina(`/t/${T}/documenti/scrivi?modello=procedura-operativa`);
    const editor = await screen.findByRole('region', { name: 'Contenuto' });
    expect(within(editor).getByDisplayValue('Chi fa che cosa.')).toBeDefined();
    expect(screen.getByDisplayValue('Procedura operativa (esempio)')).toBeDefined();
    await waitFor(() => {
      expect((screen.getByLabelText('Categoria') as HTMLSelectElement).value).toBe(C1);
    });
  });

  it('il file Word prende le immagini dall’api, non dallo storage', async () => {
    const immagine = 'a10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    const richieste: string[] = [];
    rispondi('gestione', {
      [`GET /documenti/${D1}/testo`]: () =>
        json({
          ...testoSalvato,
          contenuto: {
            blocchi: [{ tipo: 'immagine', fileId: immagine, didascalia: 'Schema' }],
          },
        }),
      [`GET /testi/immagini/${immagine}`]: () => {
        richieste.push(immagine);
        return new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      },
      [`GET /file/${immagine}/download`]: () =>
        json({ url: 'http://storage.test/img', scadeIl: new Date().toISOString() }),
      'GET http://storage.test/img': () => new Response(new Uint8Array([1]), { status: 200 }),
    });
    await apriPagina(`/t/${T}/documenti/${D1}/testo`);
    await screen.findByRole('region', { name: 'Contenuto' });
    fireEvent.click(screen.getByRole('button', { name: 'Salva come nuova versione' }));
    await waitFor(() => {
      expect(corpi.some((c) => c.k === `PUT /documenti/${D1}/testo`)).toBe(true);
    });
    expect(richieste).toEqual([immagine]);
  });
});
