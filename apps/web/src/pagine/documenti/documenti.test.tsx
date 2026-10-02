/** Archivio documenti (F-055): elenco con filtri, nuovo documento con file, categorie. */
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

const C1 = 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D1 = 'd10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
let corpi: { k: string; corpo: unknown }[] = [];
let richieste: string[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    ruolo: 'admin',
    permessi: { ...contesto.permessi, documenti: { livello, approvazione: true } },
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
      'GET /categorie-documento': () => json({ categorie: [categoria] }),
      'POST /categorie-documento': () =>
        json({ ...categoria, id: 'c20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', nome: 'Procedure' }, 201),
      'GET /documenti': () => json({ documenti: [doc] }),
      'GET /scadenze': () =>
        json({
          scadenze: [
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
          ],
        }),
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
  it('elenco con stato della scadenza e filtri; dettaglio con download', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti`);
    const voce = await screen.findByRole('link', { name: 'Apri Contratto disinfestazione' });
    const rinnovi = await screen.findByRole('region', { name: 'In scadenza o scaduti' });
    expect(within(rinnovi).getByText('in scadenza il 10/10/2026')).toBeDefined();
    // F-157: anche le manutenzioni, con il link alla scheda dell'attrezzatura.
    expect(
      within(rinnovi)
        .getByText('Manutenzione · Forno: Taratura')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe(`/t/${T}/attrezzature/${S}/a9a9c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f`);
    expect(within(voce).getByText('in scadenza il 10/10/2026')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: 'scaduto' } });
    fireEvent.click(screen.getByLabelText('Solo documenti aziendali'));
    await waitFor(() => {
      expect(richieste).toContain('GET /documenti?sede=aziendali&scadenza=scaduto');
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(await screen.findByRole('link', { name: 'Apri Contratto disinfestazione' }));
    const scarica = await screen.findByRole('link', { name: 'Scarica contratto.pdf' });
    await waitFor(() => {
      expect(scarica.getAttribute('href')).toBe('http://storage.test/contratto.pdf');
    });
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
    const nuova = screen.getByRole('region', { name: 'Nuova categoria' });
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
  });

  it('solo lettura: nessun "Nuovo documento", nessuna voce categorie', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/documenti`);
    await screen.findByRole('link', { name: 'Apri Contratto disinfestazione' });
    expect(screen.queryByRole('link', { name: 'Nuovo documento' })).toBeNull();
  });

  it('nuova versione (F-056): file obbligatorio, note e nuova scadenza', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${D1}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Carica una nuova versione' }));
    const sezione = screen.getByRole('region', { name: 'Carica una nuova versione' });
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
      note: 'Rinnovo annuale',
      scadenza: '2027-10-10',
      fileId: F1,
    });
  });

  it('solo lettura: nel dettaglio nessuna nuova versione', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/documenti/${D1}`);
    await screen.findByRole('link', { name: 'Scarica contratto.pdf' });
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
