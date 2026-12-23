/** Schermata "Oggi" (F-032): sezioni, stati con testo e simbolo, aggiornamento dopo la registrazione. */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRegistra } from '../api/registrazioni.js';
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
const P1 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P2 = '9a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C1 = 'aa0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C2 = 'ba0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const controllo = (controlloId: string, puntoId: string, nome: string) => ({
  controlloId,
  puntoId,
  nome,
  locale: 'Cucina',
  finestraInizio: '2026-01-15T07:00:00.000Z',
  finestraFine: '2026-01-15T09:00:00.000Z',
  inCorso: true,
});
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
  // Come il Dipendente: registra i controlli ma non ha il cruscotto.
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      { livello: f === 'dashboard' ? 'nessuno' : 'scrittura', approvazione: false },
    ]),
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

let oggi: object;
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      [`GET /sedi/${S}/oggi`]: () => json(oggi),
      [`POST /sedi/${S}/registrazioni`]: () => {
        oggi = {
          ...oggi,
          daFare: [controllo(C2, P2, 'Frigo latticini')],
          fatti: [
            {
              registrazioneId: 'ca0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              puntoId: P1,
              nome: 'Frigo carni',
              eseguitaIl: '2026-01-15T07:05:00.000Z',
              esito: 'non_conforme',
              valori: {},
              tardiva: false,
            },
          ],
        };
        return json(
          {
            id: 'ca0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            esito: 'non_conforme',
            fuoriLimite: ['temperatura'],
            tardiva: false,
            controlloAttesoId: C1,
            ncId: null,
          },
          201,
        );
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

beforeEach(() => {
  oggi = {
    data: '2026-01-15',
    daFare: [controllo(C1, P1, 'Frigo carni'), controllo(C2, P2, 'Frigo latticini')],
    mancati: [
      {
        ...controllo('da0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', P2, 'Congelatore 1'),
        finestraInizio: '2026-01-14T15:00:00.000Z',
      },
    ],
    fatti: [],
    aEvento: [
      { puntoId: 'ea0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', nome: 'Ricevimento merci', locale: null },
    ],
  };
});

function Registra({ client }: { client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <Pulsante />
    </QueryClientProvider>
  );
}
function Pulsante() {
  const registra = useRegistra(T, S);
  return (
    <button
      type="button"
      onClick={() => {
        registra.mutate({
          id: 'ca0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
          puntoId: P1,
          eseguitaIl: new Date().toISOString(),
          valori: {},
        });
      }}
    >
      invia
    </button>
  );
}

describe('controlli di oggi', () => {
  it('chi registra entra nei controlli di oggi: da fare, mancati, a evento', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Controlli di oggi' }),
    ).toBeDefined();
    const daFare = await screen.findByRole('region', { name: 'Da fare' });
    expect(
      within(daFare)
        .getAllByRole('link')
        .map((l) => l.getAttribute('aria-label')),
    ).toEqual(['Registra Frigo carni', 'Registra Frigo latticini']);
    expect(within(daFare).getAllByText('da fare ora')).toHaveLength(2);
    const mancati = screen.getByRole('region', { name: 'Mancati' });
    expect(within(mancati).getByText(/mancato 14\/01\/2026 16:00/)).toBeDefined();
    // F-169: dal mancato si registra in ritardo, con la finestra del controllo.
    const inRitardo = within(mancati).getByRole('link', { name: /^Registra in ritardo / });
    expect(inRitardo.getAttribute('href')).toMatch(/\?inizio=.+&fine=.+/);
    expect(
      within(screen.getByRole('region', { name: 'A evento' })).getByText('Ricevimento merci'),
    ).toBeDefined();
    // F-262: come pagina iniziale del Dipendente apre con il saluto e i numeri del giorno.
    const banner = within(screen.getByTestId('benvenuto'));
    expect(
      banner.getByRole('heading', {
        level: 2,
        name: /^(Buongiorno|Buon pomeriggio|Buonasera), Ahmed$/,
      }),
    ).toBeDefined();
    expect(
      banner.getByText('Oggi restano 2 controlli da fare e ce n’è 1 mancato da recuperare.'),
    ).toBeDefined();
    expect(screen.queryByText(/Ciao Ahmed/)).toBeNull();
  });

  it('F-274: tra i fatti, un controllo senza limite non risulta «nei limiti»', async () => {
    const fatto = {
      registrazioneId: 'ca0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
      puntoId: P1,
      nome: 'Pulizia banco',
      eseguitaIl: '2026-01-15T07:05:00.000Z',
      esito: 'senza_limite',
      valori: {},
      tardiva: false,
    };
    oggi = { ...oggi, fatti: [fatto] };
    rispondi();
    await apriPagina(`/t/${T}/oggi`);
    const fatti = within(await screen.findByRole('region', { name: 'Fatti oggi' }));
    expect(fatti.getByText('nessun limite impostato')).toBeDefined();
    expect(fatti.queryByText('nei limiti')).toBeNull();
  });

  it('F-262: azioni rapide del Dipendente, senza ripetere la pagina in cui è già', async () => {
    rispondi();
    await apriPagina(`/t/${T}`);
    const azioni = within(await screen.findByRole('region', { name: 'Azioni rapide' }));
    expect(azioni.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Leggi QR',
      'Segnala problema',
      'Ricevi merce',
      'Pulizie',
      'Etichette',
      'Carica documento',
    ]);
    // Su telefono «Scansiona QR» è un riquadro: nell'intestazione non si ripete.
    expect(
      within(screen.getByRole('main')).getAllByRole('link', { name: 'Leggi QR' }),
    ).toHaveLength(1);
    // Il titolo della pagina resta l'unico h1 e viene prima del banner.
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
      'Controlli di oggi',
    ]);
  });

  it('F-262: da «Controlli di oggi» nel menu la pagina resta senza banner', async () => {
    rispondi();
    await apriPagina(`/t/${T}/oggi`);
    await screen.findByRole('region', { name: 'Da fare' });
    expect(screen.queryByTestId('benvenuto')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Azioni rapide' })).toBeNull();
    expect(screen.getByText(/Ciao Ahmed/)).toBeDefined();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Leggi il codice QR' }),
    ).toBeDefined();
  });

  it('si aggiorna dopo una registrazione senza ricaricare', async () => {
    rispondi();
    const { queryClient } = await apriPagina(`/t/${T}`);
    await screen.findByRole('region', { name: 'Da fare' });
    render(<Registra client={queryClient} />);
    fireEvent.click(screen.getByRole('button', { name: 'invia' }));
    const fatti = await screen.findByRole('region', { name: 'Fatti oggi' });
    await waitFor(() => {
      expect(within(fatti).getByText('fuori limite')).toBeDefined();
    });
    expect(
      within(screen.getByRole('region', { name: 'Da fare' })).getAllByRole('link'),
    ).toHaveLength(1);
  });
});
