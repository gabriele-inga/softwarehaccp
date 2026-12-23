/**
 * Cruscotto (F-072, ridisegnato in F-262): banner con saluto e azioni rapide, indicatori, periodo,
 * suggerimenti che si chiudono, guida per la sede senza punti, card di analisi, stati di attesa.
 */
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vaiAllAccesso } from '../accesso.js';
import { creaQueryClient } from '../api/query.js';
import { App } from '../App.js';
import { creaRouter } from '../router.js';
import { apriPagina } from '../test/apri.js';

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
const S2 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const U = '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const id = (n: number) => `${String(n).padStart(8, '0')}-4b5a-4c6d-8e7f-9a0b1c2d3e4f`;

const me = {
  utente: { id: U, email: 'a@b.it', nome: 'Ahmed', cognome: null, emailVerificata: true },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
/** Contesto con tutto in scrittura (cruscotto in lettura), salvo i livelli indicati. */
const contesto = (
  livelli: Partial<Record<Funzionalita, string>> = {},
  funzioni: string[] = [],
) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      {
        livello: livelli[f] ?? (f === 'dashboard' ? 'lettura' : 'scrittura'),
        approvazione: false,
      },
    ]),
  ),
  capacita: [],
  piano: 'base',
  funzioni,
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

const dati = (periodo: string, mancati: number, extra: object = {}) => ({
  periodo,
  dal: '2026-09-30',
  attesi: 8,
  eseguiti: 6,
  mancati,
  inFinestra: 6,
  tardivi: 1,
  indice: 75,
  fuoriLimite: 1,
  ncAperte: [
    { gravita: { id: id(10), nome: 'Maggiore', ordine: 0, colore: 'rosso' }, n: 1 },
    { gravita: null, n: 2 },
  ],
  inScadenza: 2,
  puntiIncompleti: 2,
  ...extra,
});
const serie = (inizi: string[]) =>
  inizi.map((inizio, i) => ({
    inizio,
    attesi: i === 0 ? 0 : 4,
    inFinestra: i === 0 ? 0 : 3,
    indice: i === 0 ? null : 75,
    ncAperte: i,
    ncChiuse: 0,
    fuoriLimite: i * 2,
  }));
const controllo = (n: number, nome: string, inCorso: boolean) => ({
  controlloId: id(20 + n),
  puntoId: id(30 + n),
  nome,
  locale: 'Cucina',
  finestraInizio: '2026-10-02T07:00:00.000Z',
  finestraFine: '2026-10-02T09:00:00.000Z',
  inCorso,
});
const oggi = {
  data: '2026-10-02',
  daFare: [controllo(1, 'Frigo carni', false), controllo(2, 'Frigo latticini', true)],
  mancati: [controllo(3, 'Congelatore 1', false)],
  fatti: [],
  aEvento: [],
};
const scadenze = {
  scadenze: [
    {
      tipo: 'formazione',
      id: id(40),
      titolo: 'Sara Neri: Corso alimentaristi',
      sedeId: null,
      scadenza: '2026-09-20',
      stato: 'scaduto',
    },
    {
      tipo: 'documento',
      id: id(41),
      titolo: 'Contratto di disinfestazione',
      sedeId: S,
      scadenza: '2026-10-20',
      stato: 'in_scadenza',
    },
  ],
};
const nc = (n: number, titolo: string, gravita: object | null) => ({
  id: id(50 + n),
  codice: `NC-2026-000${String(n)}`,
  sedeId: S,
  origine: n === 1 ? 'automatica' : 'manuale',
  registrazioneId: null,
  punto: null,
  titolo,
  descrizione: null,
  rilevataIl: '2026-10-01T10:00:00.000Z',
  rilevataDa: { id: U, nome: 'Ahmed' },
  gravita,
  responsabile: null,
  stato: 'aperta',
  azioneImmediata: null,
  causa: null,
  azioneCorrettiva: null,
  scadenzaAzione: null,
  chiusaIl: null,
  esitoVerifica: null,
  verificataDa: null,
  verificataIl: null,
  firmaChiusuraId: null,
  aggiornataIl: '2026-01-15T07:05:00.000Z',
  permessi: { modifica: true, transizioni: [], verifica: false },
});
const elencoNc = {
  nc: [
    nc(1, 'Frigo carni: valore fuori limite', {
      id: id(10),
      nome: 'Maggiore',
      ordine: 0,
      colore: 'rosso',
    }),
    nc(2, 'Guarnizione da sostituire', null),
  ],
};
const punto = {
  id: id(60),
  sedeId: S,
  localeId: null,
  modelloId: id(61),
  nome: 'Frigo carni',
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
};
const membro = (n: number, io: boolean) => ({
  id: id(70 + n),
  utenteId: id(80 + n),
  nome: `Persona ${String(n)}`,
  email: `p${String(n)}@b.it`,
  ruolo: 'dipendente',
  stato: 'attivo',
  tutteLeSedi: true,
  sedi: [],
  validoAl: null,
  io,
});

let richieste: string[] = [];
type Risposte = Record<string, () => Response | Promise<Response>>;
/** Risposte dell'API finta; `extra` sostituisce o aggiunge le rotte del singolo test. */
function rispondi(extra: Risposte = {}, { dueSedi = false, ctx = contesto() } = {}) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    const mappa: Risposte = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () =>
        json({ sedi: dueSedi ? [sede, { ...sede, id: S2, nome: 'Via Po 2' }] : [sede] }),
      'GET /dashboard/sedi?periodo=oggi': () =>
        json({
          periodo: 'oggi',
          dal: '2026-10-02',
          sedi: [
            {
              sedeId: S,
              nome: 'Via Roma 1',
              attesi: 8,
              inFinestra: 6,
              indice: 75,
              mancati: 2,
              fuoriLimite: 1,
              ncAperte: 3,
            },
            {
              sedeId: S2,
              nome: 'Via Po 2',
              attesi: 0,
              inFinestra: 0,
              indice: null,
              mancati: 0,
              fuoriLimite: 0,
              ncAperte: 0,
            },
          ],
        }),
      [`GET /sedi/${S2}/dashboard?periodo=oggi`]: () => json(dati('oggi', 0)),
      [`GET /sedi/${S2}/dashboard/andamento?granularita=giorno`]: () =>
        json({ granularita: 'giorno', serie: [] }),
      [`GET /sedi/${S}/dashboard?periodo=oggi`]: () => json(dati('oggi', 0)),
      [`GET /sedi/${S}/dashboard?periodo=7g`]: () => json(dati('7g', 2)),
      [`GET /sedi/${S}/dashboard/andamento?granularita=giorno`]: () =>
        json({ granularita: 'giorno', serie: serie(['2026-09-30', '2026-10-01', '2026-10-02']) }),
      [`GET /sedi/${S}/dashboard/andamento?granularita=mese`]: () =>
        json({ granularita: 'mese', serie: serie(['2026-09-01', '2026-10-01']) }),
      [`GET /scadenze?sede=${S}`]: () => json(scadenze),
      [`GET /scadenze?sede=${S2}`]: () => json({ scadenze: [] }),
      [`GET /sedi/${S}/oggi`]: () => json(oggi),
      [`GET /sedi/${S2}/oggi`]: () => json({ ...oggi, daFare: [], mancati: [] }),
      [`GET /sedi/${S}/nc?stato=attive`]: () => json(elencoNc),
      [`GET /sedi/${S2}/nc?stato=attive`]: () => json({ nc: [] }),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [punto] }),
      [`GET /sedi/${S2}/punti-controllo`]: () => json({ punti: [punto] }),
      ...extra,
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

/** Come su desktop: le azioni rapide stanno nel banner (`useDesktop` legge `matchMedia`). */
function suDesktop() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
}

const principale = () => within(screen.getByRole('main'));
const nomi = (elementi: HTMLElement[]) => elementi.map((e) => e.textContent);

describe('cruscotto', () => {
  it('indicatori della sede, cambio periodo, collegamenti e nota sulla conformità', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Cruscotto' })).toBeDefined();
    expect(screen.getByText(/^Via Roma 1 · .+ \d{4}$/)).toBeDefined();
    const indicatori = within(await screen.findByRole('region', { name: 'Indicatori' }));
    await indicatori.findByText('su 8');
    expect(nomi(indicatori.getAllByRole('heading', { level: 3 }))).toEqual([
      'Controlli eseguiti',
      'Non conformità aperte',
      'Valori fuori limite',
      'Scadenze',
    ]);
    expect(indicatori.getByText('75 % entro la loro finestra')).toBeDefined();
    expect(indicatori.getByText('1 inserito in ritardo')).toBeDefined();
    expect(indicatori.getByText('1 Maggiore · 2 senza gravità')).toBeDefined();
    expect(indicatori.getByText('registrati oggi')).toBeDefined();
    expect(await indicatori.findByText('1 già passata')).toBeDefined();
    expect(screen.getByText(/non la conformità normativa/)).toBeDefined();
    // Come negli E2E: una sola definizione dell'indice e un solo collegamento con questi nomi.
    expect(screen.getAllByText(/Indice di completamento dei controlli/)).toHaveLength(1);
    expect(principale().getByRole('link', { name: 'Controlli di oggi' }).getAttribute('href')).toBe(
      `/t/${T}/oggi`,
    );
    expect(
      principale()
        .getByRole('link', { name: /Preparazione al controllo/ })
        .getAttribute('href'),
    ).toBe(`/t/${T}/preparazione-controllo`);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Periodo' })).getByRole('button', {
        name: '7 giorni',
      }),
    );
    await waitFor(() => {
      expect(richieste).toContain(`GET /sedi/${S}/dashboard?periodo=7g`);
    });
    // I mancati sono uno stato con simbolo e testo, non un numero colorato.
    const mancati = await indicatori.findByText('2 mancati');
    expect(mancati.closest('[data-stato]')?.getAttribute('data-stato')).toBe('critico');
    expect(indicatori.getByText('negli ultimi 7 giorni')).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Apri le registrazioni fuori limite' }).getAttribute('href'),
    ).toBe(`/t/${T}/registri?esito=non_conforme`);
    fireEvent.click(principale().getByRole('link', { name: 'Apri le non conformità' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/nc`);
    });
  });

  it('banner: saluto con il nome e frase con i numeri veri del giorno', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const banner = within(await screen.findByTestId('benvenuto'));
    expect(
      banner.getByRole('heading', {
        level: 2,
        name: /^(Buongiorno|Buon pomeriggio|Buonasera), Ahmed$/,
      }),
    ).toBeDefined();
    expect(
      await banner.findByText(
        'Oggi restano 2 controlli da fare, ce n’è 1 mancato da recuperare e ci sono 3 non conformità aperte.',
      ),
    ).toBeDefined();
  });

  it('azioni rapide su telefono: riquadri filtrati dai permessi e dalle funzioni del piano', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const azioni = within(await screen.findByRole('region', { name: 'Azioni rapide' }));
    expect(nomi(azioni.getAllByRole('link'))).toEqual([
      'Leggi QR',
      'Controlli di oggi',
      'Segnala problema',
      'Ricevi merce',
      'Pulizie',
      'Etichette',
      'Carica documento',
    ]);
    expect(azioni.getByRole('link', { name: 'Segnala problema' }).getAttribute('href')).toBe(
      `/t/${T}/nc/nuova`,
    );
    // I riquadri sono bersagli alti più di 48 px.
    for (const link of azioni.getAllByRole('link')) expect(link.className).toContain('min-h-');

    cleanup();
    richieste = [];
    // Sola lettura, ma con il calendario nel piano: resta solo quello.
    rispondi(
      {},
      {
        ctx: contesto({ registri: 'lettura', nc: 'lettura', documenti: 'lettura' }, [
          'calendario_attivita',
        ]),
      },
    );
    await apriPagina(`/t/${T}`);
    const sole = within(await screen.findByRole('region', { name: 'Azioni rapide' }));
    expect(nomi(sole.getAllByRole('link'))).toEqual(['Calendario']);
    // Chi non registra non vede i controlli di oggi (e non li chiede all'API).
    expect(screen.queryByRole('region', { name: 'Da fare oggi' })).toBeNull();
    expect(richieste).not.toContain(`GET /sedi/${S}/oggi`);
  });

  it('azioni rapide su desktop: pulsanti nel banner, senza la griglia', async () => {
    suDesktop();
    rispondi();
    await apriPagina(`/t/${T}`);
    const banner = within(await screen.findByTestId('benvenuto'));
    await waitFor(() => {
      expect(nomi(banner.getAllByRole('link'))).toEqual([
        'Registra un controllo',
        'Segnala un problema',
        'Ricevi merce',
        'Stampa etichette',
        'Carica un documento',
      ]);
    });
    expect(banner.getByRole('link', { name: 'Registra un controllo' }).getAttribute('href')).toBe(
      `/t/${T}/oggi`,
    );
    expect(screen.queryByRole('region', { name: 'Azioni rapide' })).toBeNull();
    expect(
      within(await screen.findByRole('region', { name: 'Da fare oggi' })).getByRole('link', {
        name: 'Apri i controlli di oggi',
      }),
    ).toBeDefined();
  });

  it('schede: in scadenza con lo stato, da fare oggi, non conformità da gestire', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const inScadenza = within(await screen.findByRole('region', { name: 'In scadenza' }));
    const righe = await inScadenza.findAllByRole('listitem');
    expect(righe).toHaveLength(2);
    expect(within(righe[0] as HTMLElement).getByText('Attestato di formazione')).toBeDefined();
    const scaduto = within(righe[0] as HTMLElement).getByText('scaduto il 20/09/2026');
    expect(scaduto.closest('[data-stato]')?.getAttribute('data-stato')).toBe('critico');
    const inArrivo = within(righe[1] as HTMLElement).getByText('scade il 20/10/2026');
    expect(inArrivo.closest('[data-stato]')?.getAttribute('data-stato')).toBe('attenzione');
    expect(
      within(righe[0] as HTMLElement)
        .getByRole('link')
        .getAttribute('href'),
    ).toBe(`/t/${T}/formazione`);
    expect(
      within(righe[1] as HTMLElement)
        .getByRole('link')
        .getAttribute('href'),
    ).toBe(`/t/${T}/documenti/${id(41)}`);
    expect(inScadenza.getByRole('link', { name: 'Vedi tutte le scadenze' })).toBeDefined();

    // Da fare oggi: prima il controllo con la finestra già aperta.
    const daFare = within(await screen.findByRole('region', { name: 'Da fare oggi' }));
    const controlli = await daFare.findAllByRole('listitem');
    expect(controlli.map((li) => within(li).getByText(/^Frigo/).textContent)).toEqual([
      'Frigo latticini',
      'Frigo carni',
    ]);
    expect(within(controlli[0] as HTMLElement).getByText('da fare ora')).toBeDefined();
    expect(within(controlli[1] as HTMLElement).getByText('da fare più tardi')).toBeDefined();
    expect(
      within(controlli[0] as HTMLElement)
        .getByRole('link')
        .getAttribute('href'),
    ).toBe(`/t/${T}/compila/${id(32)}`);
    expect(daFare.getByRole('link', { name: 'Tutti i controlli di oggi' })).toBeDefined();

    const daGestire = within(
      await screen.findByRole('region', { name: 'Non conformità da gestire' }),
    );
    const voci = await daGestire.findAllByRole('listitem');
    expect(voci).toHaveLength(2);
    expect(
      within(voci[0] as HTMLElement).getByText(/NC-2026-0001 · .+ · automatica/),
    ).toBeDefined();
    expect(within(voci[0] as HTMLElement).getByText('Maggiore')).toBeDefined();
    expect(within(voci[1] as HTMLElement).getByText('Senza gravità')).toBeDefined();
    expect(
      within(voci[1] as HTMLElement)
        .getByRole('link')
        .getAttribute('href'),
    ).toBe(`/t/${T}/nc/${id(52)}`);
  });

  it('suggerimenti: compaiono dai dati, si chiudono con la X e restano chiusi finché il dato non cambia', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const sezione = within(await screen.findByRole('region', { name: 'Da sistemare' }));
    await waitFor(() => {
      expect(nomi(sezione.getAllByRole('heading', { level: 3 }))).toEqual([
        'Recupera i controlli mancati',
        'Completa i punti di controllo',
        'Guarda le scadenze passate',
      ]);
    });
    expect(sezione.getByText('2 punti senza limiti o frequenza')).toBeDefined();
    expect(sezione.getByText('1 controllo non è stato fatto nella sua finestra')).toBeDefined();
    expect(sezione.getByText('1 data è già passata')).toBeDefined();
    expect(
      sezione.getByRole('link', { name: 'Apri i punti di controllo' }).getAttribute('href'),
    ).toBe(`/t/${T}/impostazioni/punti-controllo`);
    // Le illustrazioni sono decorative.
    for (const svg of screen
      .getByRole('region', { name: 'Da sistemare' })
      .querySelectorAll('li > div > svg'))
      expect(svg.getAttribute('aria-hidden')).toBe('true');

    fireEvent.click(
      sezione.getByRole('button', {
        name: 'Chiudi il suggerimento «Completa i punti di controllo»',
      }),
    );
    await waitFor(() => {
      expect(sezione.queryByText('2 punti senza limiti o frequenza')).toBeNull();
    });
    expect(JSON.parse(localStorage.getItem(`haccp.suggerimenti.${T}`) ?? '{}')).toEqual({
      puntiIncompleti: '2',
    });

    // Alla riapertura resta chiuso (gli altri no).
    cleanup();
    await apriPagina(`/t/${T}`);
    const dopo = within(await screen.findByRole('region', { name: 'Da sistemare' }));
    await dopo.findByText('1 data è già passata');
    expect(dopo.queryByText('2 punti senza limiti o frequenza')).toBeNull();

    // Un punto incompleto in più: il dato è cambiato, il suggerimento torna.
    cleanup();
    rispondi({
      [`GET /sedi/${S}/dashboard?periodo=oggi`]: () =>
        json(dati('oggi', 0, { puntiIncompleti: 3 })),
    });
    await apriPagina(`/t/${T}`);
    expect(await screen.findByText('3 punti senza limiti o frequenza')).toBeDefined();
  });

  it('senza nulla da sistemare la sezione dei suggerimenti non c’è', async () => {
    rispondi({
      [`GET /sedi/${S}/dashboard?periodo=oggi`]: () =>
        json(dati('oggi', 0, { puntiIncompleti: 0 })),
      [`GET /scadenze?sede=${S}`]: () => json({ scadenze: scadenze.scadenze.slice(1) }),
      [`GET /sedi/${S}/oggi`]: () => json({ ...oggi, mancati: [] }),
    });
    await apriPagina(`/t/${T}`);
    await screen.findByText('su 8');
    await within(await screen.findByRole('region', { name: 'In scadenza' })).findAllByRole(
      'listitem',
    );
    expect(screen.queryByRole('region', { name: 'Da sistemare' })).toBeNull();
    expect(screen.queryByTestId('guida-inizio')).toBeNull();
  });

  it('sede senza punti di controllo (M-10): guida ai prossimi passi, niente numeri enormi', async () => {
    const vuota: Risposte = {
      [`GET /sedi/${S}/dashboard?periodo=oggi`]: () =>
        json(
          dati('oggi', 0, {
            attesi: 0,
            eseguiti: 0,
            inFinestra: 0,
            tardivi: 0,
            indice: null,
            fuoriLimite: 0,
            ncAperte: [],
            inScadenza: 0,
            puntiIncompleti: 0,
          }),
        ),
      [`GET /sedi/${S}/dashboard/andamento?granularita=giorno`]: () =>
        json({ granularita: 'giorno', serie: [] }),
      [`GET /scadenze?sede=${S}`]: () => json({ scadenze: [] }),
      [`GET /sedi/${S}/oggi`]: () =>
        json({ data: '2026-10-02', daFare: [], mancati: [], fatti: [], aEvento: [] }),
      [`GET /sedi/${S}/nc?stato=attive`]: () => json({ nc: [] }),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [] }),
      'GET /persone': () => json({ membri: [membro(1, true)], inviti: [] }),
      [`GET /sedi/${S}/manuale-haccp`]: () =>
        json({ sedeId: S, puoScrivere: true, dettaglio: null, modelloId: null }),
    };
    rispondi(vuota);
    await apriPagina(`/t/${T}`);
    const guida = within(await screen.findByTestId('guida-inizio'));
    expect(guida.getByRole('heading', { level: 2, name: 'Per iniziare' })).toBeDefined();
    expect(await guida.findByText('0 di 3 completati')).toBeDefined();
    expect(nomi(guida.getAllByRole('link'))).toEqual([
      'Crea i punti',
      'Invita',
      'Carica il manuale',
    ]);
    expect(guida.getByRole('link', { name: 'Crea i punti' }).getAttribute('href')).toBe(
      `/t/${T}/impostazioni/punti-controllo`,
    );
    expect(guida.getByRole('link', { name: 'Invita' }).getAttribute('href')).toBe(
      `/t/${T}/impostazioni/persone`,
    );
    expect(guida.getByRole('link', { name: 'Carica il manuale' }).getAttribute('href')).toBe(
      `/t/${T}/documenti/manuale`,
    );
    // Il vecchio cruscotto diceva «Tutti configurati» con zero punti e il vuoto a caratteri enormi.
    expect(screen.queryByText('Tutti configurati')).toBeNull();
    const vuoto = await screen.findByText('Nessun controllo previsto finora');
    expect(vuoto.className).not.toMatch(/text-(2|3)xl|font-bold/);
    expect(screen.queryByRole('region', { name: 'Da sistemare' })).toBeNull();
    expect(
      await within(screen.getByRole('region', { name: 'Andamento' })).findByText(
        'Ancora nessun dato in questo periodo.',
      ),
    ).toBeDefined();
    // F-404 (collaudo B-11): niente «tutto a posto», ma l'invito a creare il primo punto.
    const daFareOggi = within(screen.getByRole('region', { name: 'Da fare oggi' }));
    expect(await daFareOggi.findByText(/non ci sono ancora punti di controllo/)).toBeDefined();
    expect(
      daFareOggi
        .getByRole('link', { name: 'Crea il primo punto di controllo' })
        .getAttribute('href'),
    ).toBe(`/t/${T}/impostazioni/punti-controllo`);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Si chiude con la X e resta chiusa per questa azienda.
    fireEvent.click(guida.getByRole('button', { name: 'Chiudi la guida «Per iniziare»' }));
    await waitFor(() => {
      expect(screen.queryByTestId('guida-inizio')).toBeNull();
    });
    cleanup();
    await apriPagina(`/t/${T}`);
    await screen.findByText('Nessun controllo previsto finora');
    expect(screen.queryByTestId('guida-inizio')).toBeNull();

    // Con un invito già mandato il passo delle persone risulta fatto.
    cleanup();
    localStorage.clear();
    rispondi({
      ...vuota,
      'GET /persone': () => json({ membri: [membro(1, true), membro(2, false)], inviti: [] }),
    });
    await apriPagina(`/t/${T}`);
    const conPersone = within(await screen.findByTestId('guida-inizio'));
    expect(await conPersone.findByText('1 di 3 completati')).toBeDefined();
    expect(nomi(conPersone.getAllByRole('link'))).toEqual(['Crea i punti', 'Carica il manuale']);
  });

  it('caricamento: sagome al posto dei numeri, poi i numeri', async () => {
    let arriva: (r: Response) => void = () => undefined;
    rispondi({
      [`GET /sedi/${S}/dashboard?periodo=oggi`]: () =>
        new Promise<Response>((risolvi) => {
          arriva = risolvi;
        }),
    });
    await apriPagina(`/t/${T}`);
    const regione = await screen.findByRole('region', { name: 'Indicatori' });
    const elenco = within(regione).getByRole('list');
    expect(elenco.getAttribute('aria-busy')).toBe('true');
    // Titoli e icone ci sono già; al posto dei numeri le sagome.
    expect(within(regione).getByText('Controlli eseguiti')).toBeDefined();
    expect(regione.querySelectorAll('[data-scheletro]').length).toBeGreaterThanOrEqual(4);
    expect(within(regione).queryByText('su 8')).toBeNull();

    arriva(json(dati('oggi', 0)));
    expect(await within(regione).findByText('su 8')).toBeDefined();
    expect(regione.querySelectorAll('[data-scheletro]')).toHaveLength(0);
    expect(elenco.getAttribute('aria-busy')).toBe('false');
  });

  it('pagina iniziale (M-01): mentre contesto e sedi arrivano c’è l’attesa, non il segnaposto', async () => {
    let arriva: (r: Response) => void = () => undefined;
    rispondi({
      'GET /sedi': () =>
        new Promise<Response>((risolvi) => {
          arriva = risolvi;
        }),
    });
    const router = creaRouter(createMemoryHistory({ initialEntries: [`/t/${T}`] }));
    const queryClient = creaQueryClient({ suNonAutenticato: () => vaiAllAccesso(router) });
    render(<App router={router} queryClient={queryClient} />);
    const attesa = await screen.findByTestId('inizio-in-caricamento');
    expect(attesa.getAttribute('aria-busy')).toBe('true');
    expect(within(attesa).getByRole('status').textContent).toBe('Caricamento…');
    expect(screen.queryByText(/Le sezioni si attiveranno/)).toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();

    arriva(json({ sedi: [sede] }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Cruscotto' })).toBeDefined();
    expect(screen.queryByTestId('inizio-in-caricamento')).toBeNull();
  });

  it('andamento (F-074): schede delle metriche, grafico con lettura da tastiera, tabella', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const grafico = await screen.findByRole('img', { name: /^Indice di completamento\./ });
    expect(grafico.getAttribute('aria-label')).toBe(
      'Indice di completamento. Ultimo valore: 75 %; massimo nel periodo: 75 %.',
    );
    // Una scheda per metrica con il valore sull'intero intervallo (indice ricalcolato sui totali).
    const metriche = within(screen.getByRole('group', { name: 'Metrica del grafico' }));
    expect(
      metriche.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
    ).toEqual([
      ['Indice di completamento75 %', 'true'],
      ['Non conformità aperte3', 'false'],
      ['Non conformità chiuse0', 'false'],
      ['Valori fuori limite6', 'false'],
    ]);
    // I mini-andamenti sono decorativi: il valore è scritto accanto.
    for (const svg of screen
      .getByRole('group', { name: 'Metrica del grafico' })
      .querySelectorAll('svg'))
      expect(svg.getAttribute('aria-hidden')).toBe('true');

    // Da tastiera: il focus legge l'ultimo intervallo, le frecce e Inizio/Fine gli altri.
    const lettura = screen.getByRole('group', { name: /^Grafico di Indice di completamento/ });
    fireEvent.focus(lettura);
    expect(screen.getAllByText('02/10: 75 %').length).toBeGreaterThan(0);
    fireEvent.keyDown(lettura, { key: 'Home' });
    expect(screen.getAllByText('30/09: nessun controllo').length).toBeGreaterThan(0);
    fireEvent.keyDown(lettura, { key: 'ArrowRight' });
    expect(screen.getAllByText('01/10: 75 %').length).toBeGreaterThan(0);
    fireEvent.blur(lettura);
    expect(screen.queryByText('01/10: 75 %')).toBeNull();
    // Al passaggio del puntatore sull'intervallo.
    const colonna = grafico.querySelector('[data-intervallo="2026-09-30"]');
    expect(colonna).not.toBeNull();
    fireEvent.pointerEnter(colonna as Element);
    expect(screen.getAllByText('30/09: nessun controllo').length).toBeGreaterThan(0);

    // Scegliendo un'altra metrica cambia il grafico.
    fireEvent.click(metriche.getByRole('button', { name: /^Valori fuori limite/ }));
    expect(
      screen.getByRole('img', { name: /^Valori fuori limite\./ }).getAttribute('aria-label'),
    ).toBe('Valori fuori limite. Ultimo valore: 4; massimo nel periodo: 4.');
    expect(screen.queryByRole('img', { name: /^Indice di completamento\./ })).toBeNull();

    const tabella = screen.getByRole('table', { name: 'Andamento' });
    const righe = within(tabella).getAllByRole('row');
    expect(righe).toHaveLength(4);
    expect(
      within(righe[3] as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['75 %', '2', '0', '4']);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Raggruppa per' })).getByRole('button', {
        name: 'Mesi',
      }),
    );
    await waitFor(() => {
      expect(
        within(screen.getByRole('table', { name: 'Andamento' })).getAllByRole('row'),
      ).toHaveLength(3);
    });
    expect(screen.getByRole('columnheader', { name: 'Mese' })).toBeDefined();
  });

  it('vista multi-sede (F-075): una riga per sede, il nome apre il cruscotto della sede', async () => {
    rispondi({}, { dueSedi: true });
    await apriPagina(`/t/${T}`);
    const tabella = await screen.findByRole('table', { name: 'Tutte le sedi' });
    const righe = await within(tabella).findAllByRole('row');
    expect(righe).toHaveLength(3);
    expect(
      within(righe[1] as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['75 %', '2', '1', '3']);
    expect(righe[1]?.getAttribute('aria-current')).toBe('true');
    expect(within(righe[2] as HTMLElement).getAllByRole('cell')[0]?.textContent).toBe('—');
    fireEvent.click(screen.getByRole('button', { name: 'Mostra il cruscotto di Via Po 2' }));
    await waitFor(() => {
      expect(richieste).toContain(`GET /sedi/${S2}/dashboard?periodo=oggi`);
    });
  });
});
