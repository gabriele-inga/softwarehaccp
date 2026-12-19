/** Addetti e Responsabile HACCP (F-019). */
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

const A1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const addetto = {
  id: A1,
  nome: 'Ahmed',
  cognome: 'Benali',
  mansione: 'Cuoco',
  sedi: [S],
  utente: null,
  attivo: true,
  dataCessazione: null,
};
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    ruolo: 'admin',
    permessi: {
      ...contesto.permessi,
      anagrafica: { livello, approvazione: false },
      utenti: { livello: 'nessuno', approvazione: false },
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
      'GET /file/spazio': () => json({ usatoByte: 0, limiteByte: null }),
      'GET /addetti': () =>
        json({
          addetti: [addetto],
          responsabili: [
            {
              id: 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              sedeId: null,
              addetto: { id: A1, nome: 'Ahmed Benali' },
              dal: '2026-01-01',
              al: null,
            },
          ],
        }),
      'POST /addetti': () => json({ ...addetto, nome: 'Luca' }, 201),
      'POST /responsabili-haccp': () =>
        json(
          {
            id: 'b2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            sedeId: S,
            addetto: { id: A1, nome: 'Ahmed Benali' },
            dal: '2026-10-01',
            al: null,
          },
          201,
        ),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('addetti', () => {
  it('elenco, nuovo addetto con sedi, nomina del Responsabile HACCP', async () => {
    rispondi();
    await apriPagina(`/t/${T}/altro`);
    fireEvent.click(await screen.findByRole('link', { name: 'Addetti e Responsabile HACCP' }));
    expect((await screen.findAllByText('Ahmed Benali')).length).toBeGreaterThan(0);
    // F-282: «Importa» ed «Esporta» nel menu della barra (sul telefono), con il pannello.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Importa' }));
    const importa = await screen.findByRole('dialog', { name: 'Importa gli addetti' });
    expect(
      decodeURIComponent(
        within(importa)
          .getByRole('link', { name: 'Scarica il modello vuoto' })
          .getAttribute('href') ?? '',
      ),
    ).toContain('Nome;Cognome;Mansione;Sedi;Data di cessazione');
    fireEvent.click(within(importa).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('in carica dal 01/01/2026')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo addetto' }));
    const nuovo = await screen.findByRole('form', { name: 'Nuovo addetto' });
    fireEvent.change(within(nuovo).getByLabelText('Nome'), { target: { value: 'Luca' } });
    fireEvent.change(within(nuovo).getByLabelText('Cognome'), { target: { value: 'Verdi' } });
    fireEvent.click(within(nuovo).getByLabelText('Via Roma 1'));
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Salva l’addetto' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /addetti')?.corpo).toEqual({
        nome: 'Luca',
        cognome: 'Verdi',
        mansione: '',
        sedi: [S],
        dataCessazione: null,
      });
    });
    expect(await screen.findByText('Luca Benali salvato.')).toBeDefined();
    // F-270: la nomina si apre dalla scheda del Responsabile HACCP.
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Responsabile HACCP' })).getByRole('button', {
        name: 'Indica un nuovo Responsabile HACCP',
      }),
    );
    const resp = await screen.findByRole('form', { name: 'Indica un nuovo Responsabile HACCP' });
    fireEvent.click(within(resp).getByRole('button', { name: 'Salva il Responsabile HACCP' }));
    expect(within(resp).getByText('Campo obbligatorio')).toBeDefined();
    fireEvent.change(within(resp).getByLabelText('Addetto'), { target: { value: A1 } });
    fireEvent.change(within(resp).getByLabelText('Per'), { target: { value: S } });
    fireEvent.change(within(resp).getByLabelText('Dal'), { target: { value: '2026-10-01' } });
    fireEvent.click(within(resp).getByRole('button', { name: 'Salva il Responsabile HACCP' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /responsabili-haccp')?.corpo).toEqual({
        addettoId: A1,
        sedeId: S,
        dal: '2026-10-01',
      });
    });
    expect(await screen.findByText('Responsabile HACCP salvato.')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('sola lettura: niente nuovo addetto né nomina', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/addetti`);
    await screen.findAllByText('Ahmed Benali');
    expect(screen.queryByRole('button', { name: 'Nuovo addetto' })).toBeNull();
    // F-282: chi legge soltanto esporta ma non importa.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Importa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.queryByRole('button', { name: 'Indica un nuovo Responsabile HACCP' })).toBeNull();
  });
});
