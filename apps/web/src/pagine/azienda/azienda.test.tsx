/** Creazione e anagrafica dell'azienda nella web app (F-017). */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', fetchFinto));
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const TENANT = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const utente = {
  id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  email: 'anna@esempio.it',
  nome: 'Anna',
  cognome: null,
  emailVerificata: true,
};
const me = (membership: unknown[]) => ({
  utente,
  membership,
});
const azienda = (logoFileId: string | null = null) => ({
  id: TENANT,
  ragioneSociale: 'Trattoria da Esempio',
  piva: '01234567897',
  codiceFiscale: null,
  tipologiaAttivita: 'Ristorante',
  logoFileId,
  stato: 'prova',
});
const contesto = (livello: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'prova',
  soloLettura: false,
  ruolo: livello === 'gestione' ? 'admin' : 'consulente',
  sedi: '*',
  permessi: Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione: false }])),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
const membership = [
  {
    id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    tenantId: TENANT,
    ragioneSociale: 'Trattoria da Esempio',
    statoTenant: 'attivo',
    ruolo: 'admin',
    tutteLeSedi: true,
    validoAl: null,
  },
];

type Gestore = (init: RequestInit | undefined) => Response;
function rispondi(mappa: Record<string, Gestore>) {
  fetchFinto.mockImplementation((url, init) => {
    const chiave = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '')}`;
    const g = mappa[chiave];
    return g ? Promise.resolve(g(init)) : Promise.reject(new TypeError(`non previsto: ${chiave}`));
  });
}

const corpi = (metodo: string, percorso: string) =>
  fetchFinto.mock.calls
    .filter(([url, init]) => String(url) === percorso && (init?.method ?? 'GET') === metodo)
    .map(([, init]) =>
      typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body,
    );

function compila(etichetta: string | RegExp, valore: string) {
  fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });
}

describe('crea la tua azienda', () => {
  it('chi non ha aziende ci arriva, la crea e passa all’avvio guidato', async () => {
    let creata = false;
    rispondi({
      'GET /me': () => json(me(creata ? membership : [])),
      'POST /tenant': () => {
        creata = true;
        return json(azienda(), 201);
      },
      [`GET /t/${TENANT}/azienda`]: () => json(azienda()),
      [`GET /t/${TENANT}/contesto`]: () => json(contesto('gestione')),
    });
    const { router } = await apriPagina('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Crea la tua azienda' }),
    ).toBeDefined();
    expect(router.state.location.pathname).toBe('/crea-azienda');

    compila('Nome dell’azienda (ragione sociale)', 'Trattoria da Esempio');
    compila(/Partita IVA/, '12345678901');
    fireEvent.click(screen.getByRole('button', { name: 'Crea l’azienda' }));
    expect(await screen.findByText('Partita IVA non valida: controlla le cifre')).toBeDefined();
    expect(corpi('POST', '/api/v1/tenant')).toEqual([]);

    compila(/Partita IVA/, '01234567897');
    fireEvent.click(screen.getByRole('button', { name: 'Crea l’azienda' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${TENANT}/avvio`);
    });
    expect(corpi('POST', '/api/v1/tenant')).toEqual([
      {
        ragioneSociale: 'Trattoria da Esempio',
        piva: '01234567897',
        codiceFiscale: '',
        tipologiaAttivita: '',
      },
    ]);
    // F-025: prosegue con l'avvio guidato.
    expect(await screen.findByText('Passo 1 di 4')).toBeDefined();
  });
});

describe('anagrafica', () => {
  it('con anagrafica:gestione si modifica e si carica il logo', async () => {
    let dati = azienda();
    const FILE = '9a9b1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
    rispondi({
      'GET /me': () => json(me(membership)),
      [`GET /t/${TENANT}/azienda`]: () => json(dati),
      [`GET /t/${TENANT}/contesto`]: () => json(contesto('gestione')),
      [`PATCH /t/${TENANT}/azienda`]: (init) => {
        dati = { ...dati, ...(JSON.parse(String(init?.body)) as object) };
        return json(dati);
      },
      [`POST /t/${TENANT}/file/upload-url`]: () =>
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
      [`POST /t/${TENANT}/file/${FILE}/conferma`]: () =>
        json({
          id: FILE,
          sedeId: null,
          funzionalita: 'anagrafica',
          nome: 'logo.png',
          mime: 'image/png',
          dimensione: 4,
          sha256: 'a'.repeat(64),
          caricatoIl: new Date().toISOString(),
        }),
      [`GET /t/${TENANT}/file/${FILE}/download`]: () =>
        json({ url: 'http://storage.test/logo.png', scadeIl: new Date().toISOString() }),
    });
    await apriPagina(`/t/${TENANT}/impostazioni/azienda`);
    const ragione = await screen.findByLabelText('Nome dell’azienda (ragione sociale)');
    expect((ragione as HTMLInputElement).value).toBe('Trattoria da Esempio');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    compila('Nome dell’azienda (ragione sociale)', 'Trattoria Nuova');
    fireEvent.click(screen.getByRole('button', { name: 'Salva le modifiche' }));
    expect(await screen.findByText('Dati salvati.')).toBeDefined();
    expect(corpi('PATCH', `/api/v1/t/${TENANT}/azienda`)[0]).toMatchObject({
      ragioneSociale: 'Trattoria Nuova',
    });

    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', {
      type: 'image/png',
    });
    fireEvent.change(screen.getByLabelText('Carica un logo'), { target: { files: [png] } });
    const img = await screen.findByRole('img', { name: 'Logo dell’azienda' });
    expect(img.getAttribute('src')).toBe('http://storage.test/logo.png');
    const [richiestaUpload] = corpi('POST', `/api/v1/t/${TENANT}/file/upload-url`) as Record<
      string,
      unknown
    >[];
    expect(richiestaUpload).toMatchObject({
      nome: 'logo.png',
      mime: 'image/png',
      dimensione: 4,
      funzionalita: 'anagrafica',
    });
    expect(richiestaUpload?.['sha256']).toMatch(/^[0-9a-f]{64}$/);
    expect(corpi('PATCH', `/api/v1/t/${TENANT}/azienda`).at(-1)).toEqual({ logoFileId: FILE });
  });

  it('senza anagrafica:gestione i dati sono in sola lettura', async () => {
    rispondi({
      'GET /me': () => json(me(membership)),
      [`GET /t/${TENANT}/azienda`]: () => json(azienda()),
      [`GET /t/${TENANT}/contesto`]: () => json(contesto('lettura')),
    });
    await apriPagina(`/t/${TENANT}/impostazioni/azienda`);
    expect(
      await screen.findByText('Puoi consultare questi dati ma non modificarli.'),
    ).toBeDefined();
    expect(
      (screen.getByLabelText('Nome dell’azienda (ragione sociale)') as HTMLInputElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Salva le modifiche' })).toBeNull();
    expect(screen.queryByLabelText('Carica un logo')).toBeNull();
  });
});
