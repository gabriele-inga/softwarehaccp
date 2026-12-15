/** Manuale HACCP della sede (F-174): caricamento, versioni con approvazione, compilazione. */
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
  caricaFinto.mockResolvedValue({
    id: F1,
    sedeId: S,
    funzionalita: 'documenti',
    nome: 'manuale.docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    dimensione: 4,
    sha256: 'a'.repeat(64),
    caricatoIl: new Date().toISOString(),
  });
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
const C1 = 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const versione = (numero: number, stato: string, corrente: boolean) => ({
  id: `e${String(numero)}0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  numero,
  fileId: `f${String(numero)}1c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  nomeFile: `manuale-v${String(numero)}.pdf`,
  note: null,
  caricataDa: { id: me.utente.id, nome: 'Marco' },
  caricataIl: '2026-09-30T10:00:00.000Z',
  stato,
  corrente,
  approvataDa: stato === 'approvata' ? { id: me.utente.id, nome: 'Giulia' } : null,
  approvataIl: stato === 'approvata' ? '2026-10-01T10:00:00.000Z' : null,
  notaRifiuto: null,
  firmaId: null,
});
const manuale = {
  sedeId: S,
  puoScrivere: true,
  modelloId: null,
  dettaglio: {
    documento: {
      id: D1,
      sedeId: S,
      categoria: { id: C1, nome: 'Manuale HACCP' },
      titolo: 'Manuale HACCP Via Roma',
      descrizione: null,
      scadenza: null,
      statoScadenza: 'nessuna',
      stato: 'attivo',
      versioneCorrente: versione(1, 'approvata', true),
      modificabile: true,
    },
    versioni: [versione(2, 'bozza', false), versione(1, 'approvata', true)],
    approvabile: true,
  },
};
const modello = {
  id: 'manuale-haccp',
  origine: 'piattaforma',
  daModello: null,
  titolo: 'Manuale HACCP (esempio)',
  descrizione: null,
  categoriaId: null,
  categoriaSuggerita: 'Manuale HACCP',
  sezioni: [{ titolo: 'Azienda e sede', testo: null, campi: [] }],
  attivo: true,
};

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(m: unknown) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/manuale-haccp`]: () => json(m),
      [`POST /sedi/${S}/manuale-haccp`]: () =>
        json(
          {
            documentoId: D1,
            versione: corpi.some((c) => (c.corpo as { fileId?: string }).fileId)
              ? { numero: 1, stato: 'bozza' }
              : null,
          },
          201,
        ),
      'GET /modelli-documento': () => json({ modelli: [modello] }),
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
});

describe('manuale HACCP', () => {
  it('nessun manuale: si carica il file Word e il manuale nasce in attesa di approvazione', async () => {
    rispondi({ sedeId: S, puoScrivere: true, modelloId: null, dettaglio: null });
    await apriPagina(`/t/${T}/documenti/manuale`);
    expect(await screen.findByText('Questa sede non ha ancora un manuale HACCP.')).toBeDefined();
    // F-270: nessun modulo aperto in pagina; il caricamento sta nel pannello laterale.
    expect(screen.queryByLabelText('File del manuale')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Carica il manuale (PDF o Word)' }));
    expect(screen.getByRole('dialog', { name: 'Carica il manuale (PDF o Word)' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Carica' }));
    expect(await screen.findByText('Scegli il file del manuale')).toBeDefined();
    const file = new File(['PK'], 'manuale.docx');
    fireEvent.change(screen.getByLabelText('File del manuale'), { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText('Titolo'), { target: { value: 'Manuale Via Roma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Carica' }));
    expect(
      await screen.findByText('Versione caricata: è in attesa di approvazione.'),
    ).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Il tipo Word si ricava dall'estensione quando il browser non lo indica.
    expect((caricaFinto.mock.calls[0]?.[1] as File).type).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(caricaFinto.mock.calls[0]?.[2]).toEqual({ funzionalita: 'documenti', sedeId: S });
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/manuale-haccp`)?.corpo).toEqual({
      note: null,
      titolo: 'Manuale Via Roma',
      fileId: F1,
    });
    expect(document.body.textContent).not.toMatch(/\bconforme\b|certificat|\ba norma\b/i);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('versione in vigore, storico e bozza da approvare; niente nuove versioni finché è in attesa', async () => {
    rispondi(manuale);
    await apriPagina(`/t/${T}/documenti/manuale`);
    expect(await screen.findByRole('heading', { name: 'Manuale HACCP Via Roma' })).toBeDefined();
    expect(await screen.findAllByRole('button', { name: 'Apri manuale-v1.pdf' })).toHaveLength(2);
    const versioni = screen.getByRole('region', { name: 'Tutte le versioni' });
    expect(within(versioni).getByText('In attesa di approvazione')).toBeDefined();
    expect(
      await within(versioni).findByRole('button', { name: 'Apri manuale-v2.pdf' }),
    ).toBeDefined();
    // Approvazione con firma (componente dell'archivio, F-058).
    expect(within(versioni).getByRole('button', { name: /Approva/ })).toBeDefined();
    expect(screen.getByText(/C’è già una versione in attesa di approvazione/)).toBeDefined();
    expect(
      screen.queryByRole('button', { name: 'Carica una nuova versione (PDF o Word)' }),
    ).toBeNull();
    expect(screen.queryByRole('link', { name: 'Torna ai documenti' })).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Apri nell’archivio documenti' }).getAttribute('href'),
    ).toBe(`/t/${T}/documenti/${D1}`);
  });

  it('compilazione da un modello: prepara il manuale e apre la compilazione', async () => {
    rispondi({ sedeId: S, puoScrivere: true, modelloId: null, dettaglio: null });
    const { router } = await apriPagina(`/t/${T}/documenti/manuale`);
    fireEvent.click(await screen.findByRole('button', { name: 'Compila da un modello' }));
    const scelta = await screen.findByLabelText('Modello');
    await screen.findAllByRole('option', { name: 'Manuale HACCP (esempio) (piattaforma)' });
    fireEvent.change(scelta, { target: { value: 'manuale-haccp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Compila' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/t/${T}/documenti/modelli/manuale-haccp/compila`,
      );
    });
    expect(router.state.location.search).toEqual({ documento: D1 });
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/manuale-haccp`)?.corpo).toEqual({});
  });

  it('F-251: scrive il manuale nel software partendo dal modello proposto', async () => {
    rispondi({ sedeId: S, puoScrivere: true, modelloId: null, dettaglio: null });
    const { router } = await apriPagina(`/t/${T}/documenti/manuale`);
    fireEvent.click(await screen.findByRole('button', { name: 'Scrivi il manuale nel software' }));
    const scelta = await screen.findByLabelText(
      'Parti da un modello (solo se il manuale non ha ancora un testo)',
    );
    await waitFor(() => {
      expect((scelta as HTMLSelectElement).value).toBe('manuale-haccp');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apri l’editor' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/documenti/${D1}/testo`);
    });
    expect(router.state.location.search).toEqual({ modello: 'manuale-haccp' });
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/manuale-haccp`)?.corpo).toEqual({});
  });

  it('F-251: pagina vuota se non si sceglie un modello', async () => {
    rispondi({ sedeId: S, puoScrivere: true, modelloId: null, dettaglio: null });
    const { router } = await apriPagina(`/t/${T}/documenti/manuale`);
    fireEvent.click(await screen.findByRole('button', { name: 'Scrivi il manuale nel software' }));
    const scelta = await screen.findByLabelText(
      'Parti da un modello (solo se il manuale non ha ancora un testo)',
    );
    await screen.findAllByRole('option', { name: 'Manuale HACCP (esempio) (piattaforma)' });
    fireEvent.change(scelta, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apri l’editor' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/documenti/${D1}/testo`);
    });
    expect(router.state.location.search).toEqual({});
  });

  it('solo lettura: nessun caricamento né compilazione', async () => {
    rispondi({ ...manuale, puoScrivere: false });
    await apriPagina(`/t/${T}/documenti/manuale`);
    expect(await screen.findByRole('heading', { name: 'Manuale HACCP Via Roma' })).toBeDefined();
    for (const nome of [/^Carica/, 'Compila da un modello', 'Scrivi il manuale nel software'])
      expect(screen.queryByRole('button', { name: nome })).toBeNull();
  });
});
