/** Profilo regionale (F-230): Regione, adempimenti, esempi da aggiungere, permessi. */
import { ESEMPI_REGIONALI, FUNZIONALITA } from '@haccp/shared';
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

const me = (ruolo: string) => ({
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
      ruolo,
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
});
const contesto = (ruolo: string, configura: boolean) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo,
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      {
        livello: f === 'config_registri' ? (configura ? 'gestione' : 'lettura') : 'lettura',
        approvazione: false,
      },
    ]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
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
const adempimento = {
  id: A1,
  tipo: 'formazione',
  titolo: 'Aggiornamento alimentaristi',
  descrizione: 'Corso di aggiornamento',
  link: 'https://www.regione.example/atto',
  fonte: 'Delibera di esempio',
  fileId: null,
  scadeIl: '2026-12-20',
  preavvisoGiorni: 30,
  statoScadenza: 'in_scadenza',
  attivo: true,
};

function rispondi(
  configura: boolean,
  corpi: { k: string; corpo: unknown }[],
  regione: string | null = 'molise',
) {
  fetchFinto.mockImplementation((url, init) => {
    const metodo = init?.method ?? 'GET';
    const k = `${metodo} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (metodo !== 'GET') corpi.push({ k, corpo: JSON.parse(String(init?.body)) });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me('responsabile_haccp')),
      'GET /contesto': () => json(contesto('responsabile_haccp', configura)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /profilo-regionale': () => json({ regione, adempimenti: [adempimento] }),
      'GET /profilo-regionale?tutti=true': () => json({ regione, adempimenti: [adempimento] }),
      'PUT /profilo-regionale': () => json({ regione: 'toscana' }),
      'POST /adempimenti-regionali': () => json({ ...adempimento, titolo: 'SCIA' }, 201),
      [`PATCH /adempimenti-regionali/${A1}`]: () => json({ ...adempimento, attivo: false }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

describe('profilo regionale', () => {
  it('regione, adempimento con scadenza, nuovo e disattivazione', async () => {
    const corpi: { k: string; corpo: unknown }[] = [];
    rispondi(true, corpi);
    await apriPagina(`/t/${T}/impostazioni/regione`);
    expect(await screen.findByText('Aggiornamento alimentaristi')).toBeDefined();
    expect(screen.getByText('Fonte: Delibera di esempio')).toBeDefined();
    // F-329: anche il Molise ha esempi, con il loro collegamento: tutti in una nuova scheda sicura.
    for (const a of screen.getAllByRole('link', { name: 'Apri l’atto' }))
      expect(a.getAttribute('rel')).toContain('noopener');
    expect(screen.getAllByText('Molise').length).toBeGreaterThan(0);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    const scelta = screen.getByRole('form', { name: 'Regione o Provincia autonoma' });
    fireEvent.change(within(scelta).getByLabelText('Regione o Provincia autonoma'), {
      target: { value: 'toscana' },
    });
    fireEvent.click(within(scelta).getByRole('button', { name: 'Salva la Regione' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({ k: 'PUT /profilo-regionale', corpo: { regione: 'toscana' } });
    });

    // F-270: il modulo si apre da «Nuovo requisito o adempimento».
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo requisito o adempimento' }));
    const nuovo = await screen.findByRole('form', { name: 'Nuovo requisito o adempimento' });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Aggiungi' }));
    expect(await within(nuovo).findByText('Indica almeno il titolo.')).toBeDefined();
    fireEvent.change(within(nuovo).getByLabelText('Tipo'), { target: { value: 'adempimento' } });
    fireEvent.change(within(nuovo).getByLabelText('Titolo'), { target: { value: 'SCIA' } });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Aggiungi' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /adempimenti-regionali')?.corpo).toMatchObject({
        tipo: 'adempimento',
        titolo: 'SCIA',
        scadeIl: null,
        preavvisoGiorni: null,
      });
    });
    expect(await screen.findByText('Requisito aggiunto.')).toBeDefined();

    fireEvent.click(
      screen.getByRole('button', { name: 'Disattiva «Aggiornamento alimentaristi»' }),
    );
    await waitFor(() => {
      expect(corpi).toContainEqual({
        k: `PATCH /adempimenti-regionali/${A1}`,
        corpo: { attivo: false },
      });
    });
  });

  it('esempi della Regione da aggiungere; Regione senza esempi', async () => {
    const corpi: { k: string; corpo: unknown }[] = [];
    rispondi(true, corpi, 'toscana');
    await apriPagina(`/t/${T}/impostazioni/regione`);
    const esempi = await screen.findByRole('region', { name: 'Esempi per Toscana' });
    fireEvent.click(
      within(esempi).getByRole('button', {
        name: 'Aggiungi «Formazione alimentaristi – livello 2 e responsabili»',
      }),
    );
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /adempimenti-regionali')?.corpo).toMatchObject({
        tipo: 'formazione',
        fonte: 'DGR Toscana n. 540 del 06/05/2024, Allegato A, par. 3.7',
      });
    });
    cleanup();
    // Dal F-329 ogni Regione ha esempi: il caso «senza esempi» si prova togliendone uno.
    const esempiMolise = ESEMPI_REGIONALI.molise;
    delete ESEMPI_REGIONALI.molise;
    try {
      rispondi(true, [], 'molise');
      await apriPagina(`/t/${T}/impostazioni/regione`);
      expect(await screen.findByText(/la ricerca non ha trovato un atto verificato/)).toBeDefined();
    } finally {
      ESEMPI_REGIONALI.molise = esempiMolise;
    }
  });

  it('senza gestione: solo lettura', async () => {
    rispondi(false, []);
    await apriPagina(`/t/${T}/impostazioni/regione`);
    expect(await screen.findByText('Aggiornamento alimentaristi')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo requisito o adempimento' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Disattiva/ })).toBeNull();
    expect(screen.queryByLabelText('Regione o Provincia autonoma')).toBeNull();
  });
});
