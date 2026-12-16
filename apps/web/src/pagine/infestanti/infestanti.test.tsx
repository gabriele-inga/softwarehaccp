/** Controllo infestanti (F-042): postazioni dal template e planimetria della sede. */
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

const MI = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const MT = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FILE = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const modello = (id: string, template: string) => ({
  id,
  tipo: template,
  nome: template,
  template,
  versione: 1,
  campi: [{ chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false }],
  attivo: true,
});
const punto = (n: number, modelloId: string, nome: string) => ({
  id: `a${String(n)}000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  sedeId: S,
  localeId: null,
  modelloId,
  nome,
  limiti: {},
  frequenza: null,
  apreNcAuto: true,
  gravitaNcId: null,
  azioniCorrettive: [],
  puntoCriticoCodice: null,
  qrToken: 'a'.repeat(64),
  attivo: true,
  configurato: false,
  valoriEsempio: false,
});
let corpi: { k: string; corpo: unknown }[] = [];
let planimetria: string | null = null;
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, config_registri: { livello, approvazione: false } },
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
      'GET /modelli-registro': () =>
        json({ modelli: [modello(MI, 'infestanti'), modello(MT, 'temperatura')] }),
      [`GET /sedi/${S}/punti-controllo`]: () =>
        json({ punti: [punto(1, MI, 'Postazione 1'), punto(2, MT, 'Frigo carni')] }),
      [`GET /sedi/${S}/locali`]: () => json({ locali: [] }),
      [`GET /sedi/${S}/infestanti/planimetria`]: () =>
        json({
          fileId: planimetria,
          url: planimetria ? 'http://storage.test/pianta.png' : null,
          scadeIl: planimetria ? new Date().toISOString() : null,
        }),
      [`PUT /sedi/${S}/infestanti/planimetria`]: () => {
        planimetria = (corpi.at(-1)?.corpo as { fileId: string | null }).fileId;
        return json({ fileId: planimetria });
      },
      [`POST /sedi/${S}/punti-controllo/guidata`]: () =>
        json({ punti: [punto(3, MI, 'Postazione 2')] }, 201),
      'POST /file/upload-url': () =>
        json(
          {
            fileId: FILE,
            url: 'http://storage.test/put',
            headers: { 'content-type': 'image/png' },
            scadeIl: new Date().toISOString(),
          },
          201,
        ),
      'PUT http://storage.test/put': () => new Response(null, { status: 200 }),
      [`POST /file/${FILE}/conferma`]: () =>
        json({
          id: FILE,
          sedeId: S,
          funzionalita: 'config_registri',
          nome: 'pianta.png',
          mime: 'image/png',
          dimensione: 4,
          sha256: 'a'.repeat(64),
          caricatoIl: new Date().toISOString(),
        }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  planimetria = null;
});

describe('controllo infestanti', () => {
  it('solo le postazioni infestanti, nuove postazioni e planimetria caricata', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/infestanti`);
    expect(await screen.findByText('Postazione 1')).toBeDefined();
    expect(screen.queryByText('Frigo carni')).toBeNull();
    expect(await screen.findByText('Nessuna planimetria caricata.')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // F-270: il modulo si apre da «Nuove postazioni».
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuove postazioni' }));
    await screen.findByRole('form', { name: 'Nuove postazioni' });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi le postazioni' }));
    expect(screen.getByText('Scrivi almeno una postazione.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nomi delle postazioni'), {
      target: { value: 'Postazione 2\n\nPostazione 3 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi le postazioni' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/punti-controllo/guidata`)?.corpo).toEqual({
        template: 'infestanti',
        apparecchi: [
          { nome: 'Postazione 2', localeId: null },
          { nome: 'Postazione 3', localeId: null },
        ],
      });
    });
    expect(
      await screen.findByText('Postazione aggiunta: aprila per indicare la frequenza.'),
    ).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();

    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'pianta.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText('Carica la planimetria'), {
      target: { files: [png] },
    });
    const img = await screen.findByRole('img', {
      name: 'Planimetria con le postazioni di monitoraggio',
    });
    expect(img.getAttribute('src')).toBe('http://storage.test/pianta.png');
    expect(corpi.find((c) => c.k === 'POST /file/upload-url')?.corpo).toMatchObject({
      funzionalita: 'config_registri',
      sedeId: S,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Togli la planimetria' }));
    expect(await screen.findByText('Nessuna planimetria caricata.')).toBeDefined();
  });

  it('senza gestione: niente caricamento né nuove postazioni', async () => {
    planimetria = FILE;
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/infestanti`);
    await screen.findByText('Postazione 1');
    await screen.findByRole('img', { name: 'Planimetria con le postazioni di monitoraggio' });
    expect(screen.queryByLabelText('Sostituisci la planimetria')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nuove postazioni' })).toBeNull();
  });
});
