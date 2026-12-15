/** Titolare, SCIA e visura (F-171): campi facoltativi, allegati, dati personali, sola lettura. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

// Il caricamento in due fasi è provato altrove (F-012): qui si finge il file già confermato.
const F1 = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const caricaFinto = vi.hoisted(() => vi.fn());
vi.mock('../../api/file.js', async (originale) => ({
  ...(await originale<typeof import('../../api/file.js')>()),
  caricaFile: caricaFinto,
}));

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
  caricaFinto.mockResolvedValue({ id: F1 });
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  caricaFinto.mockReset();
  vi.unstubAllGlobals();
});

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D1 = 'd10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const vuoti = (campi: string[]) => Object.fromEntries(campi.map((c) => [c, null]));
const campiAzienda = vuoti([
  'titolareNome',
  'titolareCognome',
  'titolareCodiceFiscale',
  'titolareQualifica',
  'titolareTelefono',
  'titolareEmail',
  'sedeLegaleIndirizzo',
  'sedeLegaleComune',
  'sedeLegaleProvincia',
  'sedeLegaleCap',
  'numeroRea',
  'cameraCommercio',
  'pec',
]);
const campiScia = vuoti([
  'numeroProtocollo',
  'dataPresentazione',
  'comuneSuap',
  'attivitaDichiarate',
  'riconoscimentoNumero',
  'riconoscimentoData',
]);
const datiLegali = (o: object = {}) => ({
  puoModificare: true,
  puoAllegare: true,
  campi: campiAzienda,
  visura: null,
  aggiornatoIl: null,
  ...o,
});
const scia = (o: object = {}) => ({
  sedeId: S,
  puoModificare: true,
  puoAllegare: true,
  campi: campiScia,
  ricevuta: null,
  aggiornatoIl: null,
  ...o,
});

let corpi: { k: string; corpo: unknown }[] = [];
let chiamate: string[] = [];
function rispondi(d = datiLegali(), s = scia()) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    chiamate.push(k);
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const corpo = (): Record<string, unknown> =>
      (corpi.at(-1)?.corpo ?? {}) as Record<string, unknown>;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /azienda/dati-legali': () => json(d),
      'PATCH /azienda/dati-legali': () =>
        json({
          ...d,
          campi: { ...d.campi, ...corpo() },
          aggiornatoIl: '2026-12-11T10:00:00.000Z',
        }),
      'DELETE /azienda/dati-legali/titolare': () => json({ ...d, campi: campiAzienda }),
      'POST /azienda/dati-legali/visura': () =>
        json({
          ...d,
          visura: {
            documentoId: D1,
            titolo: 'Visura camerale',
            dataDocumento: '2026-11-03',
            versione: { numero: 1, fileId: F1, nomeFile: 'visura.pdf' },
          },
        }),
      [`GET /sedi/${S}/scia`]: () => json(s),
      [`PATCH /sedi/${S}/scia`]: () =>
        json({
          ...s,
          campi: { ...s.campi, ...corpo() },
          aggiornatoIl: '2026-12-11T10:00:00.000Z',
        }),
    };
    const g =
      mappa[k] ??
      (k.startsWith('GET /file/')
        ? () => json({ url: 'http://storage.test/f.pdf', scadeIl: new Date().toISOString() })
        : undefined);
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  chiamate = [];
});

describe('titolare, SCIA e visura', () => {
  it('campi facoltativi: controllo del codice fiscale, salvataggio, accessibilità', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/dati-legali`);
    expect(
      await screen.findByRole('heading', { name: 'Titolare o legale rappresentante' }),
    ).toBeDefined();
    expect(
      await screen.findByRole('heading', { name: 'SCIA o notifica sanitaria della sede' }),
    ).toBeDefined();
    // Nessun campo obbligatorio.
    expect(document.querySelectorAll('input[required]')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Codice fiscale'), {
      target: { value: 'RSSMRA85T10A562A' },
    });
    const [salvaAzienda] = screen.getAllByRole('button', { name: 'Salva' });
    fireEvent.click(salvaAzienda as HTMLElement);
    expect(await screen.findByText('Codice fiscale non valido')).toBeDefined();
    expect(chiamate).not.toContain('PATCH /azienda/dati-legali');

    fireEvent.change(screen.getByLabelText('Codice fiscale'), {
      target: { value: 'rssmra85t10a562s' },
    });
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Mario' } });
    fireEvent.change(screen.getByLabelText('Numero REA'), { target: { value: 'RM-1234567' } });
    fireEvent.click(salvaAzienda as HTMLElement);
    expect(await screen.findByText('Dati salvati.')).toBeDefined();
    const inviato = corpi.find((c) => c.k === 'PATCH /azienda/dati-legali')?.corpo as Record<
      string,
      string
    >;
    expect(inviato).toMatchObject({
      titolareNome: 'Mario',
      titolareCodiceFiscale: 'rssmra85t10a562s',
      numeroRea: 'RM-1234567',
      pec: '',
    });

    expect(document.body.textContent).not.toMatch(
      /\bconforme\b|certificat|\ba norma\b|obbligatori/i,
    );
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('visura con data, SCIA della sede e cancellazione dei dati del titolare', async () => {
    rispondi(
      datiLegali({ campi: { ...campiAzienda, titolareNome: 'Mario', titolareCognome: 'Rossi' } }),
    );
    await apriPagina(`/t/${T}/impostazioni/dati-legali`);
    await screen.findByRole('heading', { name: 'Visura camerale' });
    const [fileVisura] = screen.getAllByLabelText('File (PDF o immagine)');
    const [dataVisura] = screen.getAllByLabelText('Data del documento');
    fireEvent.change(fileVisura as HTMLElement, {
      target: { files: [new File(['%PDF'], 'visura.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.change(dataVisura as HTMLElement, { target: { value: '2026-11-03' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Allega' })[0] as HTMLElement);
    expect(await screen.findByText('Documento del 03/11/2026 · Versione 1')).toBeDefined();
    expect(caricaFinto.mock.calls[0]?.[2]).toEqual({ funzionalita: 'documenti', sedeId: null });
    expect(corpi.find((c) => c.k === 'POST /azienda/dati-legali/visura')?.corpo).toEqual({
      fileId: F1,
      dataDocumento: '2026-11-03',
    });

    // SCIA della sede corrente.
    fireEvent.change(await screen.findByLabelText('Numero o protocollo'), {
      target: { value: 'PROT-42' },
    });
    fireEvent.change(screen.getByLabelText('Data di presentazione'), {
      target: { value: '2026-03-15' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Salva' })[1] as HTMLElement);
    expect(await screen.findByText('Dati della SCIA salvati.')).toBeDefined();
    expect(corpi.find((c) => c.k === `PATCH /sedi/${S}/scia`)?.corpo).toMatchObject({
      numeroProtocollo: 'PROT-42',
      dataPresentazione: '2026-03-15',
    });

    // Dati personali: scaricabili e cancellabili dopo conferma.
    // F-237: si aprono nel visualizzatore, la richiesta parte solo all'apertura.
    expect(
      screen.getByRole('button', { name: 'Scarica i dati del titolare (JSON)' }),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Cancella i dati del titolare' }));
    // F-270: conferma nel pannello, non con la finestra del browser.
    const conferma = await screen.findByRole('dialog', { name: 'Cancella i dati del titolare' });
    expect(chiamate).not.toContain('DELETE /azienda/dati-legali/titolare');
    fireEvent.click(within(conferma).getByRole('button', { name: 'Cancella i dati' }));
    expect(await screen.findByText('Dati personali del titolare cancellati.')).toBeDefined();
    expect(chiamate).toContain('DELETE /azienda/dati-legali/titolare');
    await waitFor(() => {
      expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('');
    });
  });

  it('sola lettura: campi disabilitati, nessun salvataggio né allegato né cancellazione', async () => {
    rispondi(
      datiLegali({ puoModificare: false, puoAllegare: false }),
      scia({ puoModificare: false, puoAllegare: false }),
    );
    await apriPagina(`/t/${T}/impostazioni/dati-legali`);
    expect(
      await screen.findByText('Puoi consultare questi dati ma non modificarli.'),
    ).toBeDefined();
    expect((screen.getByLabelText('Cognome') as HTMLInputElement).disabled).toBe(true);
    expect(await screen.findByLabelText('Numero o protocollo')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Salva' })).toBeNull();
    expect(screen.queryByLabelText('File (PDF o immagine)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancella i dati del titolare' })).toBeNull();
  });
});
