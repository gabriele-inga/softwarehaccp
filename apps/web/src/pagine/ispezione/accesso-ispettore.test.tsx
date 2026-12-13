/** Link in sola lettura per l'organo di controllo (F-172): generazione e vista senza account. */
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
const TOKEN = 'a'.repeat(20) + 'B'.repeat(20) + '_-9';
const ID = (n: number) => `${String(n).padStart(8, '0')}-4b5a-4c6d-8e7f-9a0b1c2d3e4f`;
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const nonTrovato = () =>
  json({ errore: { codice: 'NON_TROVATO', messaggio: 'Risorsa non trovata' } }, 404);

const vistaPubblica = {
  ragioneSociale: 'Trattoria da Mario',
  sede: 'Via Roma 1',
  dal: '2026-09-03',
  al: '2026-10-02',
  scadeIl: '2026-10-02T18:00:00.000Z',
  sezioni: ['manuale', 'registri', 'documenti', 'pacchetto'],
  anagrafica: null,
  manuale: null,
  piani: null,
  registri: [
    {
      puntoId: ID(2),
      punto: 'Frigo 1',
      registro: 'Temperature',
      numero: 3,
      nonConformi: 0,
      ultima: '2026-10-01T08:00:00.000Z',
    },
  ],
  nc: null,
  pulizie: null,
  procedure: null,
  strumenti: null,
  documenti: [
    {
      id: ID(4),
      titolo: 'Analisi acqua',
      categoria: 'Analisi',
      aziendale: false,
      scadenza: null,
      fileId: ID(5),
    },
  ],
  attestati: null,
  ddt: null,
  pacchetto: 'in_coda',
};

interface Chiamata {
  k: string;
  token: string | undefined;
  corpo: unknown;
}
let chiamate: Chiamata[] = [];

function rispondi(extra: Record<string, () => Response> = {}, ruolo = 'admin') {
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
        ruolo,
        tutteLeSedi: true,
        validoAl: null,
      },
    ],
  };
  const contesto = {
    membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    statoTenant: 'attivo',
    soloLettura: false,
    ruolo,
    sedi: '*',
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
  const vistaInterna = {
    sedeId: S,
    dal: '2026-09-03',
    al: '2026-10-02',
    piani: [],
    registri: [],
    nc: [],
    documenti: [],
    attestati: null,
    ddt: [],
    lottiInGiacenza: 0,
    verifiche: null,
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    chiamate.push({
      k,
      token: headers['x-accesso-ispettore'],
      corpo: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null,
    });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/ispezione`]: () => json(vistaInterna),
      [`POST /sedi/${S}/ispezione/avvio`]: () => new Response(null, { status: 204 }),
      [`GET /sedi/${S}/accesso-ispettore`]: () => json({ attivo: null }),
      ...extra,
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  chiamate = [];
});

describe('vista senza account dell’organo di controllo', () => {
  it('mostra solo le sezioni incluse, con nota di sola lettura e scaricamenti con il token', async () => {
    rispondi({
      'GET /ispettore': () => json(vistaPubblica),
      [`GET /ispettore/file/${ID(5)}?scopo=anteprima`]: () =>
        json({ url: 'http://storage.test/analisi.pdf', scadeIl: new Date().toISOString() }),
    });
    await apriPagina(`/ispettore#${TOKEN}`);
    expect(screen.getByRole('heading', { level: 1, name: 'Consultazione in sola lettura' }));
    expect(
      screen.getByText(/Vista in sola lettura messa a disposizione dall’azienda/),
    ).toBeDefined();
    expect(await screen.findByText('Trattoria da Mario · Via Roma 1')).toBeDefined();
    expect(screen.getByText('Registri dal 03/09/2026 al 02/10/2026')).toBeDefined();
    expect(screen.getByText('Temperature · Frigo 1')).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Manuale HACCP della sede' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Impresa e sede' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Piano HACCP in vigore' })).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Non conformità aperte o del periodo' }),
    ).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Pulizie e sanificazioni' })).toBeNull();
    expect(screen.getByText(/Il pacchetto è in preparazione/)).toBeDefined();
    // Nessuna navigazione dell'app, nessuna richiesta di sessione o dell'azienda.
    expect(screen.queryByTestId('barra-inferiore')).toBeNull();
    expect(chiamate.filter((c) => c.k !== 'GET /ispettore')).toEqual([]);
    expect(chiamate[0]?.token).toBe(TOKEN);
    expect(document.body.textContent).not.toMatch(/garantit|certificat|a norma/i);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // F-237: il file si apre nel visualizzatore con il token (scopo `anteprima`).
    fireEvent.click(screen.getByRole('button', { name: 'Apri Analisi acqua' }));
    expect(await screen.findByRole('dialog', { name: 'Analisi acqua' })).toBeDefined();
    await waitFor(() => {
      expect(
        chiamate.find((c) => c.k === `GET /ispettore/file/${ID(5)}?scopo=anteprima`)?.token,
      ).toBe(TOKEN);
    });
  });

  it('pulizie (F-173) incluse: con chi e quando, senza collegamenti all’app', async () => {
    rispondi({
      'GET /ispettore': () =>
        json({
          ...vistaPubblica,
          sezioni: ['pulizie'],
          registri: null,
          documenti: null,
          pacchetto: null,
          pulizie: {
            totale: 3,
            voci: [
              {
                id: ID(10),
                voceId: ID(11),
                attivita: 'sanificazione',
                superficie: 'Taglieri',
                localeId: ID(12),
                locale: 'Cucina',
                prodotto: null,
                eseguitaIl: '2026-10-01T18:30:00.000Z',
                addettoId: ID(13),
                addetto: 'Ahmed Karim',
                tardiva: true,
                motivoRitardo: 'Rete assente',
                versione: 1,
              },
            ],
          },
        }),
    });
    await apriPagina(`/ispettore#${TOKEN}`);
    expect(await screen.findByRole('heading', { name: 'Pulizie e sanificazioni' })).toBeDefined();
    expect(screen.getByText('Sanificazione · Taglieri · Cucina')).toBeDefined();
    expect(screen.getByText('01/10/2026, 20:30 · Ahmed Karim · inserita in ritardo')).toBeDefined();
    expect(screen.getByText('Mostrate le 1 più recenti di 3.')).toBeDefined();
    // Nessun collegamento allo storico dell'app (l'ispettore non ha un account).
    expect(screen.queryByRole('link', { name: 'Apri lo storico completo' })).toBeNull();
    expect(chiamate.filter((c) => c.k !== 'GET /ispettore')).toEqual([]);
  });

  it('procedure e strumenti (F-253): testo delle procedure, verifiche e rapporti con il token', async () => {
    rispondi({
      'GET /ispettore': () =>
        json({
          ...vistaPubblica,
          sezioni: ['procedure', 'strumenti'],
          registri: null,
          documenti: null,
          pacchetto: null,
          procedure: [
            {
              id: ID(20),
              titolo: 'Pulizia e sanificazione',
              aziendale: true,
              versione: 2,
              approvataIl: '2026-09-10T08:00:00.000Z',
              sezioni: [{ titolo: 'Scopo', testo: 'Tenere pulita la cucina' }],
            },
          ],
          strumenti: {
            strumenti: [
              {
                id: ID(21),
                nome: 'Termometro sonda',
                tipo: 'sonda',
                codice: 'T-01',
                attrezzatura: null,
                ultimaVerificaIl: '2026-10-05',
                ultimoEsito: 'entro_tolleranza',
                prossimaVerificaIl: '2027-04-01',
              },
            ],
            verifiche: [
              {
                strumento: 'Termometro sonda',
                codice: 'T-01',
                tipo: 'taratura',
                eseguitaIl: '2026-10-05',
                unitaMisura: '°C',
                valoreRiferimento: 0,
                valoreLetto: 0.3,
                tolleranza: 0.5,
                esito: 'entro_tolleranza',
                note: null,
                rapporti: [{ fileId: ID(22), nome: 'Rapporto taratura.pdf' }],
              },
            ],
          },
        }),
      [`GET /ispettore/file/${ID(22)}?scopo=anteprima`]: () =>
        json({ url: 'http://storage.test/rapporto.pdf', scadeIl: new Date().toISOString() }),
    });
    await apriPagina(`/ispettore#${TOKEN}`);
    expect(
      await screen.findByRole('heading', { name: 'Procedure operative in vigore' }),
    ).toBeDefined();
    expect(screen.getByText('Pulizia e sanificazione · versione 2')).toBeDefined();
    fireEvent.click(screen.getByText('Leggi il testo'));
    expect(screen.getByText('Tenere pulita la cucina')).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Strumenti di misura' })).toBeDefined();
    expect(screen.getByText('Termometro sonda (sonda)')).toBeDefined();
    expect(
      screen.getByText(
        'codice T-01 · ultima verifica 05/10/2026: entro la tolleranza · prossima entro il 01/04/2027',
      ),
    ).toBeDefined();
    expect(screen.getByText('Termometro sonda (T-01) · Taratura del 05/10/2026')).toBeDefined();
    expect(
      screen.getByText('entro la tolleranza · riferimento 0 °C, letto 0,3 °C, tolleranza ±0,5'),
    ).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Apri Rapporto taratura.pdf' }));
    await waitFor(() => {
      expect(
        chiamate.find((c) => c.k === `GET /ispettore/file/${ID(22)}?scopo=anteprima`)?.token,
      ).toBe(TOKEN);
    });
  });

  it('link non valido, scaduto o revocato: messaggio neutro', async () => {
    rispondi({ 'GET /ispettore': nonTrovato });
    await apriPagina(`/ispettore#${TOKEN}`);
    expect(await screen.findByText(/Link non valido, scaduto o revocato/)).toBeDefined();
  });

  it('senza token nel link: nessuna richiesta', async () => {
    rispondi();
    await apriPagina('/ispettore');
    expect(screen.getByText(/Il link è incompleto/)).toBeDefined();
    expect(chiamate).toEqual([]);
  });
});

describe('generazione del link nella modalità ispezione', () => {
  it('Admin: sezioni minime proposte, durata, QR e link mostrati una sola volta', async () => {
    rispondi({
      [`POST /sedi/${S}/accesso-ispettore`]: () =>
        json(
          {
            id: ID(7),
            sedeId: S,
            sezioni: ['manuale', 'piano', 'registri', 'nc'],
            dal: '2026-09-03',
            al: '2026-10-02',
            creatoIl: new Date().toISOString(),
            scadeIl: '2026-10-02T18:00:00.000Z',
            scaduto: false,
            pacchetto: null,
            url: `http://localhost:5173/ispettore#${TOKEN}`,
            qrSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
          },
          201,
        ),
    });
    await apriPagina(`/t/${T}/ispezione`);
    const pannello = await screen.findByTestId('pannello-ispettore');
    fireEvent.click(screen.getByText('Link per l’organo di controllo (QR)'));
    expect(pannello).toBeDefined();
    const casella = (nome: string) => screen.getByRole('checkbox', { name: new RegExp(nome) });
    expect((casella('Manuale HACCP') as HTMLInputElement).checked).toBe(true);
    expect((casella('Registri del periodo') as HTMLInputElement).checked).toBe(true);
    expect((casella('Impresa, titolare e SCIA') as HTMLInputElement).checked).toBe(false);
    expect((casella('Attestati di formazione') as HTMLInputElement).checked).toBe(false);
    // F-173: le pulizie riportano i nomi degli addetti ⇒ non proposte e segnalate.
    expect((casella('Pulizie e sanificazioni') as HTMLInputElement).checked).toBe(false);
    expect(casella('Pulizie e sanificazioni').closest('label')?.textContent).toContain(
      'dati personali',
    );
    expect((screen.getByLabelText('Validità del link') as HTMLSelectElement).value).toBe('8');
    fireEvent.click(casella('DDT del periodo'));
    fireEvent.change(screen.getByLabelText('Validità del link'), { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Genera link e QR' }));
    await waitFor(() => {
      expect(chiamate.find((c) => c.k === `POST /sedi/${S}/accesso-ispettore`)?.corpo).toEqual({
        sezioni: ['manuale', 'piano', 'registri', 'nc', 'ddt'],
        durataOre: 24,
        dal: '2026-09-03',
        al: '2026-10-02',
      });
    });
    expect(await screen.findByText(/Link generato/)).toBeDefined();
    expect(
      screen.getByRole('img', { name: 'QR del link per l’organo di controllo' }),
    ).toBeDefined();
    expect((screen.getByTestId('link-ispettore') as HTMLInputElement).value).toBe(
      `http://localhost:5173/ispettore#${TOKEN}`,
    );
  });

  it('Dipendente: nessun pannello', async () => {
    rispondi({}, 'dipendente');
    await apriPagina(`/t/${T}/ispezione`);
    await screen.findByText('Nessun piano approvato.');
    expect(screen.queryByTestId('pannello-ispettore')).toBeNull();
  });
});
