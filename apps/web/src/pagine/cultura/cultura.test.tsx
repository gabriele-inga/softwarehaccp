/** Cultura della sicurezza alimentare (F-233): riepilogo, comunicazioni, segnalazioni, evidenze. */
import { FUNZIONALITA, PUNTI_SEZIONE_CULTURA } from '@haccp/shared';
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
const P = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V = 'c1c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C1 = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const G1 = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const E1 = 'f1f00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const U = '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = (ruolo: string) => ({
  utente: { id: U, email: 'a@b.it', nome: 'Anna', cognome: null, emailVerificata: true },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo,
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
});
const contesto = (ruolo: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo,
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'gestione', approvazione: true }]),
  ),
  capacita: [],
  piano: 'pro',
  funzioni: ['audit_interni'],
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
const pagina = (gestione: boolean) => ({
  sedeId: S,
  riepilogo: PUNTI_SEZIONE_CULTURA.map((p) => ({
    chiave: p.chiave,
    titolo: p.titolo,
    riferimento: p.riferimento,
    evidenze: p.chiave === 'comunicazione' ? 2 : 0,
    ultimaEvidenzaIl: p.chiave === 'comunicazione' ? '2026-12-01' : null,
    indicatori: p.indicatori.map((chiave) => ({
      chiave,
      valore: chiave === 'ultimoRiesameIl' ? '2026-11-30' : 1,
    })),
  })),
  evidenze: [
    {
      id: E1,
      sedeId: S,
      data: '2026-12-01',
      componente: 'comunicazione',
      tipo: 'Riunione di inizio turno',
      descrizione: 'Ripasso degli allergeni',
      partecipanti: null,
      medie: null,
      allegati: [],
      registratoDa: 'Anna',
    },
  ],
  comunicazioni: [
    {
      id: C1,
      sedeId: S,
      titolo: 'Nuovo dispenser',
      testo: 'Usatelo sempre.',
      componente: 'comunicazione',
      destinatariRuoli: [],
      presaVisione: true,
      notifica: false,
      allegati: [],
      pubblicataDa: 'Giulia',
      pubblicataIl: '2026-12-02T09:00:00.000Z',
      lettaIl: null,
      letture: gestione ? [{ nome: 'Ahmed', lettaIl: '2026-12-02T10:00:00.000Z' }] : [],
    },
  ],
  segnalazioni: [
    {
      id: G1,
      sedeId: S,
      testo: 'La cella non chiude',
      autore: 'Ahmed',
      mia: !gestione,
      stato: 'aperta',
      ncId: null,
      notaGestione: null,
      creataIl: '2026-12-03T09:00:00.000Z',
      gestitaIl: null,
    },
  ],
  impostazioni: { questionarioAttivo: false },
  piani: [{ id: P, titolo: 'Piano HACCP', conSezione: false, bozzaId: V }],
  gestione,
  segnala: true,
});

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(ruolo = 'admin') {
  const gestione = ruolo !== 'dipendente';
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const base = `/sedi/${S}/cultura`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me(ruolo)),
      'GET /contesto': () => json(contesto(ruolo)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET ${base}`]: () => json(pagina(gestione)),
      [`POST ${base}/comunicazioni/${C1}/presa-visione`]: () =>
        json({ ...pagina(gestione).comunicazioni[0], lettaIl: '2026-12-04T09:00:00.000Z' }),
      [`POST ${base}/segnalazioni`]: () => json(pagina(gestione).segnalazioni[0], 201),
      [`POST ${base}/segnalazioni/${G1}/gestione`]: () =>
        json({ ...pagina(gestione).segnalazioni[0], stato: 'nc', ncId: E1 }),
      [`POST ${base}/evidenze`]: () => json(pagina(gestione).evidenze[0], 201),
      [`PUT ${base}/impostazioni`]: () => json({ questionarioAttivo: true }),
      [`POST /versioni/${V}/sezione-cultura`]: () =>
        json(
          { id: E1, chiave: 'cultura_sicurezza', titolo: 'Cultura', contenuto: '', ordine: 9 },
          201,
        ),
      'POST /checklist-verifica': () =>
        json({ id: E1, nome: 'x', descrizione: null, voci: [], attiva: true }, 201),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

const accessibile = async () => {
  const esito = await axe.run(document.documentElement, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
};

describe('cultura della sicurezza alimentare', () => {
  it('riepilogo senza giudizi, sezione del piano, comunicazione, segnalazione, evidenza', async () => {
    rispondi();
    await apriPagina(`/t/${T}/cultura`);
    expect(await screen.findByText('Evidenze per punto')).toBeDefined();
    expect(screen.getByText(/2 evidenze registrate · ultima il 01\/12\/2026/)).toBeDefined();
    expect(screen.getAllByText('Nessuna evidenza registrata').length).toBe(8);
    expect(screen.getByText(/Ultimo riesame firmato: 30\/11\/2026/)).toBeDefined();
    expect(document.body.textContent).not.toMatch(/conforme|certificat|a norma|soddisfatt/i);
    await accessibile();

    // Sezione del piano nella bozza.
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la sezione alla bozza' }));
    await waitFor(() => {
      expect(corpi.length + fetchFinto.mock.calls.length).toBeGreaterThan(0);
      expect(
        fetchFinto.mock.calls.some(([u]) => String(u).includes(`/versioni/${V}/sezione-cultura`)),
      ).toBe(true);
    });

    // Prese visione visibili a chi gestisce.
    expect(screen.getByText(/1 presa visione: Ahmed/)).toBeDefined();

    // Segnalazione ⇒ NC.
    fireEvent.click(screen.getByRole('button', { name: 'Apri una non conformità' }));
    await waitFor(() => {
      expect(
        corpi.find((c) => c.k === `POST /sedi/${S}/cultura/segnalazioni/${G1}/gestione`)?.corpo,
      ).toEqual({
        azione: 'nc',
      });
    });

    // Nuova evidenza: il tipo di esempio imposta il punto; nessuna media senza questionario.
    expect(screen.queryByLabelText('Tipo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova evidenza' }));
    const modulo = screen.getByRole('dialog', { name: 'Nuova evidenza' });
    expect(within(modulo).queryByText(/Medie del questionario/)).toBeNull();
    fireEvent.change(within(modulo).getByLabelText('Tipo'), {
      target: { value: 'Affiancamento o supervisione sul posto' },
    });
    expect(
      (within(modulo).getByLabelText('Punto del capitolo XI bis') as HTMLSelectElement).value,
    ).toBe('formazione_supervisione');
    fireEvent.change(within(modulo).getByLabelText('Descrizione'), {
      target: { value: 'Affiancamento del nuovo cuoco' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra l’evidenza' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/cultura/evidenze`)?.corpo).toMatchObject({
        componente: 'formazione_supervisione',
        tipo: 'Affiancamento o supervisione sul posto',
        descrizione: 'Affiancamento del nuovo cuoco',
        medie: null,
      });
    });

    expect(await screen.findByText('Evidenza registrata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();

    // F-270: la comunicazione senza testo non parte e il pannello dice che cosa manca.
    fireEvent.click(screen.getByRole('button', { name: 'Nuova comunicazione' }));
    const comunicazione = screen.getByRole('dialog', { name: 'Nuova comunicazione' });
    fireEvent.click(within(comunicazione).getByRole('button', { name: 'Pubblica' }));
    expect(within(comunicazione).getAllByText('Campo obbligatorio')).toHaveLength(2);
    expect(corpi.some((c) => c.k.endsWith('/cultura/comunicazioni'))).toBe(false);
    fireEvent.click(within(comunicazione).getByRole('button', { name: 'Chiudi' }));

    // L'eliminazione si conferma nel pannello, senza finestre del browser.
    fireEvent.click(screen.getByRole('button', { name: /^Elimina l’evidenza/ }));
    const conferma = screen.getByRole('dialog', { name: 'Elimina l’evidenza' });
    fireEvent.click(within(conferma).getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Questionario spento di default; checklist di esempio senza frequenza.
    expect(screen.getByText('Spento')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Crea la checklist di esempio' }));
    await waitFor(() => {
      const corpo = corpi.find((c) => c.k === 'POST /checklist-verifica')?.corpo as {
        nome: string;
        voci: unknown[];
      };
      expect(corpo.nome).toMatch(/esempio/);
      expect(corpo.voci).toHaveLength(6);
    });
  });

  it('dipendente: legge, conferma la presa visione e segnala; nessuna gestione', async () => {
    rispondi('dipendente');
    await apriPagina(`/t/${T}/cultura`);
    expect(await screen.findByText('Nuovo dispenser')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuova evidenza' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nuova comunicazione' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apri una non conformità' })).toBeNull();
    expect(screen.queryByText('Impostazioni della sede')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Confermo di aver letto' }));
    await waitFor(() => {
      expect(
        fetchFinto.mock.calls.some(([u]) =>
          String(u).includes(`/comunicazioni/${C1}/presa-visione`),
        ),
      ).toBe(true);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Nuova segnalazione' }));
    fireEvent.change(screen.getByLabelText('Cosa vuoi segnalare?'), {
      target: { value: 'Manca il sapone' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invia la segnalazione' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/cultura/segnalazioni`)?.corpo).toEqual({
        testo: 'Manca il sapone',
      });
    });
    await accessibile();
  });
});
