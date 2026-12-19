/** Attrezzature (F-047): elenco, nuova, scheda con punti collegati e QR. */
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

const A1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P2 = 'b2b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PIANO = 'c1c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const INT = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const attrezzatura = {
  id: A1,
  sedeId: S,
  localeId: null,
  nome: 'Frigo carni',
  tipo: 'Frigorifero',
  marcaModello: null,
  matricola: 'SN-1',
  attiva: true,
};
const punto = (id: string, nome: string, attrezzaturaId: string | null) => ({
  id,
  sedeId: S,
  localeId: null,
  modelloId: 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  attrezzaturaId,
  nome,
  limiti: {},
  frequenza: null,
  apreNcAuto: false,
  gravitaNcId: null,
  azioniCorrettive: [],
  puntoCriticoCodice: null,
  qrToken: 'a'.repeat(64),
  attivo: true,
  configurato: false,
  valoriEsempio: false,
});
let corpi: { k: string; corpo: unknown }[] = [];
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
      [`GET /sedi/${S}/locali`]: () => json({ locali: [] }),
      [`GET /sedi/${S}/attrezzature`]: () => json({ attrezzature: [attrezzatura] }),
      [`POST /sedi/${S}/attrezzature`]: () => json(attrezzatura, 201),
      [`GET /sedi/${S}/attrezzature/${A1}`]: () =>
        json({
          ...attrezzatura,
          punti: [{ id: P1, nome: 'Frigo carni – temperatura', attivo: true }],
          piani: [
            {
              id: PIANO,
              attrezzaturaId: A1,
              descrizione: 'Pulizia condensatore',
              frequenza: { ogni: 3, unita: 'mesi' },
              prossimaIl: '2026-10-15',
              preavvisoGiorni: null,
              fornitoreId: null,
              attivo: true,
            },
          ],
          interventi: [],
        }),
      [`PATCH /sedi/${S}/attrezzature/${A1}`]: () => json({ ...attrezzatura, attiva: false }),
      // F-221: strumenti di misura collegati.
      [`GET /sedi/${S}/strumenti?attrezzatura=${A1}`]: () => json({ strumenti: [] }),
      [`GET /sedi/${S}/punti-controllo`]: () =>
        json({
          punti: [punto(P1, 'Frigo carni – temperatura', A1), punto(P2, 'Frigo latticini', null)],
        }),
      [`PATCH /sedi/${S}/punti-controllo/${P2}`]: () => json(punto(P2, 'Frigo latticini', A1)),
      [`POST /sedi/${S}/attrezzature/${A1}/piani`]: () =>
        json(
          {
            id: PIANO,
            attrezzaturaId: A1,
            descrizione: 'x',
            frequenza: { ogni: 1, unita: 'mesi' },
            prossimaIl: '2026-11-01',
            preavvisoGiorni: 7,
            fornitoreId: null,
            attivo: true,
          },
          201,
        ),
      [`POST /sedi/${S}/attrezzature/${A1}/interventi`]: () =>
        json(
          {
            id: INT,
            attrezzaturaId: A1,
            pianoId: null,
            tipo: 'straordinaria',
            eseguitoIl: '2026-10-01',
            eseguitoDaTesto: 'x',
            esito: 'negativo',
            note: null,
            allegati: [],
            ncId: null,
          },
          201,
        ),
      'GET /qr/tok': () =>
        json({ sedeId: S, puntoId: null, attrezzaturaId: A1, nome: 'Frigo carni' }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('attrezzature', () => {
  it('elenco e nuova attrezzatura', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/attrezzature`);
    expect(await screen.findByText('Frigo carni')).toBeDefined();
    // F-281: «Importa» ed «Esporta» nel menu della barra (sul telefono), con il pannello.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Importa' }));
    const importa = await screen.findByRole('dialog', { name: 'Importa le attrezzature' });
    expect(
      decodeURIComponent(
        within(importa)
          .getByRole('link', { name: 'Scarica il modello vuoto' })
          .getAttribute('href') ?? '',
      ),
    ).toContain('Nome;Locale;Tipo;Marca e modello;Matricola');
    fireEvent.click(within(importa).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    expect(screen.queryByLabelText('Nome')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova attrezzatura' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Friggitrice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi l’attrezzatura' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/attrezzature`)?.corpo).toEqual({
        nome: 'Friggitrice',
        localeId: null,
        tipo: '',
      });
    });
    expect(await screen.findByText('Attrezzatura aggiunta.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('scheda: punti collegati, collega un punto, disattiva, etichetta QR', async () => {
    rispondi();
    const { router } = await apriPagina('/q/tok');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/attrezzature/${S}/${A1}`);
    });
    expect(await screen.findByRole('link', { name: 'Frigo carni – temperatura' })).toBeDefined();
    // F-237: l'etichetta si apre nel visualizzatore.
    expect(screen.getByRole('button', { name: 'Scarica l’etichetta QR (PDF)' })).toBeDefined();
    expect(screen.getByText('Nessun intervento registrato.')).toBeDefined();
    expect(screen.getByText('Ogni 3 mesi · prossima il 15/10/2026')).toBeDefined();
    // F-270: il punto si sceglie nel pannello laterale.
    expect(screen.queryByLabelText('Collega un punto di controllo')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Collega un punto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Collega' }));
    expect(screen.getByText('Campo obbligatorio')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Collega un punto di controllo'), {
      target: { value: P2 },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Collega' }));
    expect(await screen.findByText('Punto di controllo collegato.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Disattiva' }));
    await waitFor(() => {
      expect(corpi.map((c) => c.corpo)).toEqual([{ attrezzaturaId: A1 }, { attiva: false }]);
    });
    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/attrezzature/${S}/${A1}`);
    await screen.findByRole('link', { name: 'Frigo carni – temperatura' });
    expect(screen.queryByRole('button', { name: 'Disattiva' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica i dati' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Collega un punto' })).toBeNull();
  });

  it('modifica i dati nel pannello: salva, chiude e conferma in pagina', async () => {
    rispondi();
    await apriPagina(`/t/${T}/attrezzature/${S}/${A1}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica i dati' }));
    const modulo = screen.getByRole('form', { name: 'Modifica i dati' });
    fireEvent.change(within(modulo).getByLabelText('Matricola'), { target: { value: 'SN-2' } });
    // Con qualcosa di scritto la chiusura chiede conferma.
    fireEvent.click(within(modulo).getByRole('button', { name: 'Annulla' }));
    expect(await screen.findByText('Chiudere senza salvare?')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Continua a compilare' }));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva le modifiche' }));
    expect(await screen.findByText('Dati dell’attrezzatura salvati.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi.find((c) => c.k.startsWith('PATCH'))?.corpo).toMatchObject({ matricola: 'SN-2' });
  });

  it('manutenzioni (F-048): nuovo piano e intervento con esito negativo e NC', async () => {
    rispondi();
    await apriPagina(`/t/${T}/attrezzature/${S}/${A1}`);
    const nuovoPiano = await screen.findByRole('button', { name: 'Nuovo piano di manutenzione' });
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(nuovoPiano);
    const piano = screen.getByRole('form', { name: 'Nuovo piano di manutenzione' });
    fireEvent.change(within(piano).getByLabelText('Descrizione (es. pulizia del condensatore)'), {
      target: { value: 'Sanificazione guarnizioni' },
    });
    fireEvent.change(within(piano).getByLabelText('Ogni'), { target: { value: '2' } });
    fireEvent.change(within(piano).getByLabelText('Unità'), { target: { value: 'settimane' } });
    fireEvent.change(within(piano).getByLabelText('Prossima scadenza'), {
      target: { value: '2026-10-20' },
    });
    fireEvent.change(
      within(piano).getByLabelText('Avviso “in scadenza” (giorni prima, facoltativo)'),
      { target: { value: '7' } },
    );
    fireEvent.click(within(piano).getByRole('button', { name: 'Aggiungi il piano' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/piani'))?.corpo).toEqual({
        descrizione: 'Sanificazione guarnizioni',
        frequenza: { ogni: 2, unita: 'settimane' },
        prossimaIl: '2026-10-20',
        preavvisoGiorni: 7,
      });
    });

    expect(await screen.findByText('Piano di manutenzione aggiunto.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Registra un intervento' }));
    const intervento = screen.getByRole('form', { name: 'Registra un intervento' });
    fireEvent.change(within(intervento).getByLabelText('Intervento'), { target: { value: PIANO } });
    fireEvent.change(within(intervento).getByLabelText('Eseguito il'), {
      target: { value: '2026-10-01' },
    });
    fireEvent.change(within(intervento).getByLabelText('Eseguito da (persona o ditta)'), {
      target: { value: 'Ditta Freddo' },
    });
    fireEvent.click(within(intervento).getByLabelText('Esito negativo'));
    fireEvent.click(within(intervento).getByLabelText('Apri una non conformità'));
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(intervento).getByRole('button', { name: 'Registra l’intervento' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/interventi'))?.corpo).toEqual({
        tipo: 'programmata',
        pianoId: PIANO,
        eseguitoIl: '2026-10-01',
        eseguitoDaTesto: 'Ditta Freddo',
        esito: 'negativo',
        note: '',
        allegati: [],
        apriNc: true,
      });
    });
    expect(await screen.findByText('Intervento registrato.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });
});
