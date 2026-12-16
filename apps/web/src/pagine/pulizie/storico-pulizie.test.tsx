/** F-173: storico di pulizie e sanificazioni per addetto, con filtri e inserimenti tardivi. */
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

const L1 = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L2 = 'b2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const U1 = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const U2 = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const esecuzione = (
  n: number,
  o: {
    superficie: string;
    attivita?: 'pulizia' | 'sanificazione';
    locale?: [string, string];
    addetto?: [string, string];
    il: string;
    tardiva?: boolean;
    motivoRitardo?: string | null;
    prodotto?: string | null;
    versione?: number;
  },
) => ({
  id: `f${String(n)}000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  voceId: `c${String(n)}000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  attivita: o.attivita ?? 'pulizia',
  superficie: o.superficie,
  localeId: (o.locale ?? [L1])[0],
  locale: (o.locale ?? [L1, 'Cucina'])[1],
  prodotto: o.prodotto ?? null,
  eseguitaIl: o.il,
  addettoId: (o.addetto ?? [U1])[0],
  addetto: (o.addetto ?? [U1, 'Ahmed Karim'])[1],
  tardiva: o.tardiva ?? false,
  motivoRitardo: o.motivoRitardo ?? null,
  versione: o.versione ?? 1,
});
const tutte = [
  esecuzione(1, {
    superficie: 'Piano di lavoro',
    il: '2026-10-04T18:00:00.000Z',
    tardiva: true,
    motivoRitardo: 'Rete assente',
  }),
  esecuzione(2, {
    superficie: 'Taglieri',
    attivita: 'sanificazione',
    il: '2026-10-03T18:00:00.000Z',
    versione: 2,
  }),
  esecuzione(3, {
    superficie: 'Tavoli',
    locale: [L2, 'Sala'],
    addetto: [U2, 'Giulia Verdi'],
    il: '2026-10-02T18:00:00.000Z',
  }),
];
const opzioni = {
  addetti: [
    { id: U1, nome: 'Ahmed Karim' },
    { id: U2, nome: 'Giulia Verdi' },
  ],
  locali: [
    { id: L1, nome: 'Cucina' },
    { id: L2, nome: 'Sala' },
  ],
};
let richieste: string[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url) => {
    const k = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
    richieste.push(k);
    if (k.startsWith(`/sedi/${S}/piano-pulizie/storico`)) {
      const q = new URLSearchParams(k.split('?')[1] ?? '');
      const voci = tutte.filter(
        (v) =>
          (!q.get('addetto') || v.addettoId === q.get('addetto')) &&
          (!q.get('locale') || v.localeId === q.get('locale')) &&
          (!q.get('attivita') || v.attivita === q.get('attivita')),
      );
      return Promise.resolve(json({ voci, totale: voci.length, cursore: null, ...opzioni }));
    }
    const mappa: Record<string, () => Response> = {
      '/me': () => json(me),
      '/contesto': () => json(contesto),
      '/sedi': () => json({ sedi: [sede] }),
      '/notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`/sedi/${S}/oggi`]: () =>
        json({ data: '2026-10-05', daFare: [], mancati: [], fatti: [], aEvento: [] }),
      [`/sedi/${S}/piano-pulizie`]: () => json({ voci: [] }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

describe('storico pulizie (F-173)', () => {
  it('data e ora, voce, addetto, attività e inserimento tardivo; filtri per addetto, locale e attività', async () => {
    rispondi();
    await apriPagina(`/t/${T}/pulizie/storico`);
    expect(
      await screen.findByRole('heading', { name: 'Storico di pulizie e sanificazioni' }),
    ).toBeDefined();
    expect(await screen.findByText('3 esecuzioni')).toBeDefined();
    // Nei test valgono le righe del telefono: la tabella c'è solo da 1280 px (F-270).
    const elenco = () => screen.getByRole('list', { name: 'Storico di pulizie e sanificazioni' });
    const righe = [...elenco().children];
    expect(righe).toHaveLength(3);
    expect(righe[0]?.textContent).toContain('Piano di lavoro');
    expect(righe[0]?.textContent).toContain('Ahmed Karim');
    expect(righe[0]?.textContent).toContain('Inserita in ritardo');
    // Il motivo sta fuori dall'etichetta, così può andare a capo.
    expect(within(righe[0] as HTMLElement).getByText('Rete assente')).toBeDefined();
    expect(righe[1]?.textContent).toContain('Sanificazione');
    expect(righe[1]?.textContent).toContain('Corretta');
    expect(righe[2]?.textContent).toContain('Giulia Verdi');
    expect(righe[2]?.textContent).toContain('Sala');
    // Data e ora locali; la riga apre la registrazione.
    expect(
      within(elenco()).getByRole('link', {
        name: 'Apri la registrazione di Piano di lavoro del 04/10/2026, 20:00',
      }),
    ).toBeDefined();
    expect(within(elenco()).getByText('Registrata da Giulia Verdi')).toBeDefined();
    // È una voce del menu: nessuna freccia verso un'altra pagina.
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: 'Torna alle pulizie da fare' }),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Addetto'), { target: { value: U2 } });
    await waitFor(() => {
      expect(elenco().children).toHaveLength(1);
    });
    expect(richieste.some((r) => r.includes(`addetto=${U2}`))).toBe(true);
    fireEvent.change(screen.getByLabelText('Addetto'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Attività'), { target: { value: 'sanificazione' } });
    expect(await screen.findByText('1 esecuzione')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Attività'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Locale'), { target: { value: L2 } });
    await waitFor(() => {
      expect(richieste.some((r) => r.includes(`locale=${L2}`))).toBe(true);
    });
    fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-10-01' } });
    await waitFor(() => {
      expect(richieste.some((r) => r.includes('dal=2026-10-01'))).toBe(true);
    });

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('nessuna esecuzione con i filtri: messaggio; collegamento dalle pulizie da fare', async () => {
    rispondi();
    await apriPagina(`/t/${T}/pulizie`);
    fireEvent.click(
      await screen.findByRole('link', { name: 'Storico delle pulizie e sanificazioni' }),
    );
    expect(await screen.findByText('3 esecuzioni')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Addetto'), { target: { value: U2 } });
    fireEvent.change(screen.getByLabelText('Attività'), { target: { value: 'sanificazione' } });
    expect(
      await screen.findByText('Nessuna pulizia o sanificazione registrata con questi filtri.'),
    ).toBeDefined();
  });
});
