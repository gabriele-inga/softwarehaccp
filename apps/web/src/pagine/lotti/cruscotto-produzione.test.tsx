/** Cruscotto di produzione e tracciabilità (F-245). */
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
      ragioneSociale: 'Laboratorio',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
const contesto = (anagrafica = 'lettura') => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: {
    ...Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
    ),
    anagrafica: { livello: anagrafica, approvazione: false },
  },
  capacita: [],
  piano: 'pro',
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

const serie = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 10, 13 + i)).toISOString().slice(0, 10);
  return { giorno: d, lotti: i === 29 ? 3 : i === 28 ? 1 : 0 };
});
const cruscotto = (giorni: number) => ({
  oggi: '2026-12-12',
  dal: '2026-11-13',
  giorniScadenze: giorni,
  indicatori: {
    prodottiAttivi: 4,
    lottiProdotti: 4,
    spedizioni: 2,
    lottiMateriaDisponibili: 9,
    richiamiAperti: 1,
    lottiBloccati: 0,
  },
  lottiAlGiorno: serie,
  inScadenza: [
    {
      tipo: 'materia',
      id: '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
      codice: 'FAR-1',
      nome: 'Farina',
      scadenza: '2026-12-10',
      residuo: 12.5,
      unita: 'kg',
      scaduto: true,
    },
    ...(giorni >= 14
      ? [
          {
            tipo: 'prodotto',
            id: '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            codice: 'PANE-1',
            nome: 'Pane',
            scadenza: '2026-12-20',
            residuo: null,
            unita: null,
            scaduto: false,
          },
        ]
      : []),
  ],
  sottoScorta: [
    {
      materiaPrimaId: '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
      materia: 'Farina',
      giacenza: 4,
      minimo: 10,
      unita: 'kg',
      lottiNonConfrontabili: 1,
    },
  ],
});

let richieste: string[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url) => {
    const k = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
    const mappa: Record<string, () => Response> = {
      '/me': () => json(me),
      '/contesto': () => json(contesto()),
      '/sedi': () => json({ sedi: [sede] }),
      '/notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
    };
    const g = mappa[k];
    if (g) return Promise.resolve(g());
    if (k.startsWith(`/sedi/${S}/cruscotto-produzione?`)) {
      const giorni = Number(new URLSearchParams(k.split('?')[1]).get('giorni'));
      richieste.push(k);
      return Promise.resolve(json(cruscotto(giorni)));
    }
    return Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

describe('cruscotto di produzione', () => {
  it('indicatori, grafico con tabella, scadenze con finestra e «Nuovo lotto»', async () => {
    rispondi();
    await apriPagina(`/t/${T}/cruscotto-produzione`);
    const indicatori = await screen.findByRole('region', { name: 'Indicatori' });
    expect(within(indicatori).getByText('Lotti di materie prime disponibili')).toBeDefined();
    expect(await within(indicatori).findByText('9')).toBeDefined();
    expect(within(indicatori).getByText('1 da verificare')).toBeDefined();
    expect(within(indicatori).getByText('Nessuno')).toBeDefined();
    expect(richieste[0]).toContain('giorni=7');

    const grafico = screen.getByRole('img', { name: /Lotti prodotti al giorno dal 13\/11\/2026/ });
    expect(grafico.getAttribute('aria-label')).toContain('4 in tutto, al massimo 3');
    expect(screen.getByTitle('12/12/2026: 3 lotti')).toBeDefined();
    expect(screen.getByRole('table')).toBeDefined();

    const scadenze = screen.getByRole('list', { name: 'Lotti in scadenza' });
    expect(within(scadenze).getByText('Scaduto il 10/12/2026')).toBeDefined();
    expect(within(scadenze).getByText(/Giacenza: 12,5\skg/)).toBeDefined();
    // F-250: materie sotto scorta con giacenza e minimo, e il collegamento all'elenco.
    const sotto = screen.getByRole('list', { name: 'Sotto scorta' });
    expect(within(sotto).getByText(/Giacenza 4\skg, minimo 10\skg/)).toBeDefined();
    expect(within(sotto).getByText(/1 lotto con un’altra unità/)).toBeDefined();
    expect(
      screen.getByRole('link', { name: 'Elenco delle materie sotto scorta' }).getAttribute('href'),
    ).toBe(`/t/${T}/lotti#sotto-scorta`);
    // F-270: gli indicatori portano alla loro pagina; niente azioni che ripetono il menu.
    expect(
      screen
        .getByRole('link', { name: 'Richiami e ritiri aperti: apri il registro' })
        .getAttribute('href'),
    ).toBe(`/t/${T}/richiami`);
    expect(screen.queryByRole('heading', { name: 'Azioni rapide' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nuovo lotto' })).toBeDefined();

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Finestra più ampia: compare il lotto di pane; valore non valido segnalato.
    fireEvent.change(screen.getByLabelText('Entro quanti giorni'), { target: { value: '14' } });
    expect(await screen.findByText('Pane · PANE-1')).toBeDefined();
    expect(screen.getByText('Giacenza non indicata')).toBeDefined();
    expect(richieste.at(-1)).toContain('giorni=14');
    fireEvent.change(screen.getByLabelText('Entro quanti giorni'), { target: { value: '500' } });
    expect(await screen.findByText('Scegli un numero di giorni da 0 a 365.')).toBeDefined();
    await waitFor(() => {
      expect(richieste.at(-1)).toContain('giorni=14');
    });
    // Il modulo si apre qui, nel pannello laterale.
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo lotto' }));
    expect(await screen.findByRole('form', { name: 'Nuovo lotto di produzione' })).toBeDefined();
  });
});
