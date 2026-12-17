/** F-277: percorso guidato: passi per ruolo, partenza, avanzamento tra le pagine, uscita, geometria. */
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pezzi } from '../componenti/nomi-interfaccia.js';
import { i18next } from '../i18n/index.js';
import { it as testi } from '../i18n/it.js';
import type { ContestoMenu } from '../menu.js';
import { apriPagina } from '../test/apri.js';
import { giriPerArea, passiDi } from './giri.js';
import { daEvidenziare, postoScheda } from './posto.js';
import { chiudiGiro } from './stato.js';

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const fetchFinto = vi.fn<typeof fetch>();
const json = (corpo: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json' },
  });

function contesto(
  livelli: Partial<Record<Funzionalita, string>>,
  predefinito = 'nessuno',
): ContestoMenu {
  return {
    permessi: Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: livelli[f] ?? predefinito, approvazione: false }]),
    ) as unknown as ContestoMenu['permessi'],
    capacita: [],
    funzioni: ['calendario_attivita', 'audit_interni', 'report_avanzati'],
  };
}
const TUTTO = contesto({}, 'gestione');
const DIPENDENTE = contesto({
  registri: 'scrittura',
  nc: 'scrittura',
  documenti: 'lettura',
  formazione: 'lettura',
  piano: 'lettura',
});

/** L'api della pagina iniziale quanto basta: senza sedi resta il segnaposto con il suo titolo. */
function rispondi({
  giroDaFare,
  erroreSegna = false,
}: {
  giroDaFare?: boolean;
  erroreSegna?: boolean;
}) {
  fetchFinto.mockImplementation((url, init) => {
    const u = String(url);
    if (u === '/api/v1/me/giro-iniziale' && init?.method === 'POST') {
      return erroreSegna
        ? Promise.reject(new TypeError('rete assente'))
        : Promise.resolve(json(null, 204));
    }
    if (u === '/api/v1/me') {
      return Promise.resolve(
        json({
          utente: {
            id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
            email: 'ahmed@esempio.it',
            nome: 'Ahmed',
            cognome: 'Karim',
            emailVerificata: true,
          },
          membership: [
            {
              id: A,
              tenantId: A,
              ragioneSociale: 'Trattoria',
              statoTenant: 'attivo',
              ruolo: 'auditor',
              tutteLeSedi: true,
              validoAl: null,
            },
          ],
          ...(giroDaFare === undefined ? {} : { giroDaFare }),
        }),
      );
    }
    if (u.endsWith('/contesto')) {
      return Promise.resolve(
        json({
          membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
          statoTenant: 'attivo',
          soloLettura: false,
          ruolo: 'auditor',
          sedi: '*',
          permessi: contesto({ nc: 'lettura' }).permessi,
          capacita: [],
          piano: 'base',
          funzioni: [],
          limiti: { sedi: 1, storageGb: 5 },
        }),
      );
    }
    if (u.endsWith('/sedi')) return Promise.resolve(json({ sedi: [] }));
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}
const segnati = () =>
  fetchFinto.mock.calls.filter(([u]) => String(u) === '/api/v1/me/giro-iniziale').length;

beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
  localStorage.setItem('haccp.cookie.visto', '1');
});
afterEach(() => {
  cleanup();
  act(chiudiGiro);
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const giro = () => screen.findByTestId('giro-guidato', undefined, { timeout: 4000 });
const premi = (dentro: HTMLElement, nome: string) => {
  fireEvent.click(within(dentro).getByRole('button', { name: nome }));
};

describe('passi secondo il ruolo', () => {
  it('ogni giro passa solo dalle pagine che chi guarda può aprire', () => {
    const id = (c: ContestoMenu, computer = true) =>
      passiDi('iniziale', c, computer).map((p) => p.id);
    expect(id(TUTTO)).toEqual([
      'benvenuto',
      'giornata',
      'daFare',
      'menuComputer',
      'registri',
      'nc',
      'ricerca',
      'emergenza',
      'notifiche',
      'profilo',
      'fine',
    ]);
    expect(id(TUTTO, false)).toContain('menuTelefono');
    expect(id(TUTTO, false)).not.toContain('menuComputer');
    const niente = contesto({});
    expect(id(niente)).not.toContain('registri');
    expect(id(niente)).not.toContain('daFare');
    expect(id(niente)).not.toContain('emergenza');
    expect(giriPerArea(TUTTO)).toHaveLength(6);
    expect(giriPerArea(DIPENDENTE)).not.toContain('impostazioni');
    expect(passiDi('impostazioni', DIPENDENTE, true)).toEqual([]);
    expect(giriPerArea(undefined)).toEqual([]);
  });

  it('i nomi citati nei testi esistono nell’interfaccia', () => {
    const t = (chiave: string) => {
      expect(i18next.exists(chiave), chiave).toBe(true);
      return i18next.t(chiave as 'nav:altro');
    };
    for (const passo of Object.values(testi.giro.passi)) {
      for (const testo of [passo.titolo, passo.testo]) {
        expect(pezzi(testo, t).every((p) => !p.testo.includes('{{'))).toBe(true);
      }
    }
  });
});

describe('giro iniziale', () => {
  it('parte da solo la prima volta, attraversa le pagine e alla fine torna all’inizio', async () => {
    rispondi({ giroDaFare: true });
    const { router } = await apriPagina(`/t/${A}`);
    const g = await giro();
    expect(within(g).getByRole('heading', { name: 'Ti faccio vedere il programma' })).toBeDefined();
    const esito = await axe.run(g, { rules: { 'color-contrast': { enabled: false } } });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // Il focus è sulla spiegazione, che ha titolo e testo come nome e descrizione.
    const scheda = within(g).getByRole('group', { name: 'Ti faccio vedere il programma' });
    expect(document.activeElement).toBe(scheda);

    premi(g, 'Inizia');
    // Invio sulla scheda e frecce: avanti e indietro senza mouse.
    fireEvent.keyDown(within(g).getByRole('group'), { key: 'Enter' });
    expect(within(g).getByRole('heading', { name: 'Le cose che fai più spesso' })).toBeDefined();
    fireEvent.keyDown(g, { key: 'ArrowLeft' });
    expect(within(g).getByRole('heading', { name: 'La tua giornata' })).toBeDefined();
    fireEvent.keyDown(g, { key: 'ArrowRight' });
    premi(g, 'Avanti');
    expect(within(g).getByRole('heading', { name: 'Il menu' })).toBeDefined();
    premi(g, 'Avanti');
    expect(within(g).getByRole('heading', { name: 'Quando qualcosa non va' })).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/nc`);
    });
    while (within(g).queryByRole('button', { name: 'Avanti' })) premi(g, 'Avanti');
    expect(within(g).getByRole('heading', { name: 'Fatto' })).toBeDefined();
    expect(segnati()).toBe(0);
    premi(g, 'Fine');
    await waitFor(() => {
      expect(screen.queryByTestId('giro-guidato')).toBeNull();
      expect(router.state.location.pathname).toBe(`/t/${A}`);
    });
    expect(segnati()).toBe(1);
    // Non riparte, neanche tornando sulla pagina iniziale.
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(screen.queryByTestId('giro-guidato')).toBeNull();
  });

  it('si salta subito, anche senza rete, o si chiude con Esc', async () => {
    rispondi({ giroDaFare: true, erroreSegna: true });
    await apriPagina(`/t/${A}`);
    premi(await giro(), 'Salta il giro');
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(screen.queryByTestId('giro-guidato')).toBeNull();
    expect(segnati()).toBe(1);

    cleanup();
    rispondi({ giroDaFare: true });
    await apriPagina(`/t/${A}`);
    fireEvent.keyDown(await giro(), { key: 'Escape' });
    expect(screen.queryByTestId('giro-guidato')).toBeNull();
  });

  it.each([
    ['già fatto', { giroDaFare: false }, `/t/${A}`],
    ['copia salvata prima di questa versione', {}, `/t/${A}`],
    ['altra pagina', { giroDaFare: true }, `/t/${A}/nc`],
  ])('non parte: %s', async (_, me, percorso) => {
    rispondi(me);
    await apriPagina(percorso);
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(screen.queryByTestId('giro-guidato')).toBeNull();
  });
});

describe('giri da rifare', () => {
  it('dal Menu si rifà il giro iniziale senza cambiare lo stato dell’account', async () => {
    rispondi({ giroDaFare: false });
    const { router } = await apriPagina(`/t/${A}/altro`);
    fireEvent.click(await screen.findByRole('button', { name: 'Rifai il giro iniziale' }));
    const g = await giro();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}`);
    });
    premi(g, 'Chiudi il giro');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/altro`);
    });
    expect(segnati()).toBe(0);
  });

  it('dalla guida parte un giro di area; alla fine se ne sceglie un altro', async () => {
    rispondi({ giroDaFare: false });
    const { router } = await apriPagina(`/t/${A}/altro?finestra=guida`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    fireEvent.click(await within(guida).findByRole('button', { name: 'Giro di Oggi' }));
    const g = await giro();
    expect(screen.queryByRole('dialog', { name: 'Guida' })).toBeNull();
    while (within(g).queryByRole('button', { name: /^(Inizia|Avanti)$/ })) {
      fireEvent.click(within(g).getByRole('button', { name: /^(Inizia|Avanti)$/ }));
    }
    fireEvent.click(within(g).getByRole('button', { name: 'Piano e documenti' }));
    const altro = await screen.findByRole('dialog', { name: 'Giro di Piano e documenti' });
    fireEvent.keyDown(altro, { key: 'Escape' });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/altro`);
    });
  });
});

describe('evidenza', () => {
  it('oscura tutto tranne l’elemento; se l’elemento manca la scheda resta e si va avanti', async () => {
    // In jsdom niente ha una misura.
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
    const vero = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.dataset['giro'] !== 'ricerca') return vero.call(this);
      const r = { x: 100, y: 20, left: 100, top: 20, right: 300, bottom: 60 };
      return { ...r, width: 200, height: 40, toJSON: () => r };
    });
    rispondi({ giroDaFare: false });
    await apriPagina(`/t/${A}/altro`);
    fireEvent.click(await screen.findByRole('button', { name: 'Rifai il giro iniziale' }));
    const g = await giro();
    premi(g, 'Inizia');
    // «La tua giornata»: in questa pagina il banner non c'è.
    expect(within(g).queryByTestId('giro-evidenza')).toBeNull();
    while (!within(g).queryByRole('heading', { name: 'Cerca qualsiasi cosa' })) premi(g, 'Avanti');
    const evidenza = await within(g).findByTestId('giro-evidenza');
    expect(evidenza.style.left).toBe('94px');
    expect(evidenza.style.width).toBe('212px');
  });

  const vista = { larghezza: 1000, altezza: 800 };
  const scheda = { larghezza: 300, altezza: 200 };

  it('il riquadro comprende tutti gli elementi e non esce dallo schermo', () => {
    expect(daEvidenziare([], vista)).toBeNull();
    expect(
      daEvidenziare(
        [
          { x: 100, y: 100, larghezza: 100, altezza: 40 },
          { x: 100, y: 150, larghezza: 300, altezza: 40 },
        ],
        vista,
      ),
    ).toEqual({ x: 94, y: 94, larghezza: 312, altezza: 102 });
    expect(daEvidenziare([{ x: -50, y: 700, larghezza: 2000, altezza: 400 }], vista)).toEqual({
      x: 2,
      y: 694,
      larghezza: 996,
      altezza: 104,
    });
    // Del tutto fuori: niente riquadro.
    expect(daEvidenziare([{ x: 10, y: 900, larghezza: 50, altezza: 50 }], vista)).toBeNull();
  });

  it('la scheda non copre l’elemento e resta sullo schermo', () => {
    const posto = (x: number, y: number, larghezza: number, altezza: number) =>
      postoScheda({ x, y, larghezza, altezza }, scheda, vista);
    expect(postoScheda(null, scheda, vista)).toEqual({ x: 350, y: 300 });
    expect(posto(400, 20, 100, 40)).toEqual({ x: 300, y: 72 });
    expect(posto(0, 740, 1000, 58)).toEqual({ x: 350, y: 528 });
    expect(posto(0, 0, 250, 800)).toEqual({ x: 262, y: 300 });
    expect(posto(700, 0, 300, 800)).toEqual({ x: 388, y: 300 });
    expect(posto(0, 0, 1000, 800)).toEqual({ x: 688, y: 588 });
    // Telefono: scheda larga quasi quanto lo schermo.
    expect(
      postoScheda(
        { x: 300, y: 10, larghezza: 48, altezza: 48 },
        { larghezza: 351, altezza: 200 },
        { larghezza: 375, altezza: 812 },
      ),
    ).toEqual({ x: 12, y: 70 });
  });
});
