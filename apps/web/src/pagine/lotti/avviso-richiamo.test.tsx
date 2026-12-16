/** Avviso di richiamo al consumatore e di revoca (F-249). */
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
const R = 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const A = 'c2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F = 'c3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const contesto = (approvazione: boolean) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: {
    ...Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
    ),
    richiami: { livello: 'scrittura', approvazione },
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
const proposta = {
  data: '2026-12-13',
  marchio: '',
  denominazione: 'Ravioli',
  operatore: 'Laboratorio',
  lotto: 'RAV-1',
  marchioIdentificazione: '',
  produttore: 'Laboratorio',
  sedeStabilimento: 'Via Roma 1, Bologna',
  scadenza: '20/12/2026',
  pesoVolume: '',
  motivo: 'Prodotto non conforme',
  avvertenze: '',
};
const avviso = (campi = proposta, stampe = 0) => ({
  id: A,
  richiamoId: R,
  tipo: 'richiamo',
  campi,
  foto1FileId: F,
  foto2FileId: null,
  canali: ['cartellonistica'],
  promemoria: ['autorita'],
  aggiornatoIl: '2026-12-13T10:00:00.000Z',
  aggiornatoDa: 'Ahmed',
  stampe,
  ultimaStampaIl: stampe ? '2026-12-13T10:05:00.000Z' : null,
});

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi({ approvazione = true, salvato = false, consentito = true } = {}) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const base = `/sedi/${S}/richiami/${R}/avvisi`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(approvazione)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET ${base}`]: () => json({ consentito, avvisi: salvato ? [avviso()] : [], proposta }),
      [`PUT ${base}/richiamo`]: () => json(avviso()),
      [`POST ${base}/richiamo/stampa`]: () => json(avviso(proposta, 1)),
      [`GET /file/${F}/download`]: () =>
        json({ url: 'blob:foto', scadeIl: '2026-12-13T10:10:00.000Z' }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('avviso di richiamo al consumatore (F-249)', () => {
  it('propone i campi del registro, avvisa sul motivo generico e chiede la foto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/richiami/${R}/avviso/richiamo`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Avviso di richiamo al consumatore' }),
    ).toBeTruthy();
    const lotto = await screen.findByLabelText<HTMLInputElement>('Lotto di produzione');
    expect(lotto.value).toBe('RAV-1');
    expect(screen.getByLabelText<HTMLInputElement>('Denominazione di vendita').value).toBe(
      'Ravioli',
    );
    // Motivo generico: avviso, non blocco.
    expect(screen.getByText(/Il motivo sembra generico/)).toBeTruthy();
    expect(screen.getByText(/Per stampare mancano:.*Foto del prodotto/)).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Stampa o salva in PDF' }).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivo del richiamo'), {
      target: { value: 'Possibile presenza di frammenti di vetro nella confezione da 250 g' },
    });
    expect(screen.queryByText(/Il motivo sembra generico/)).toBeNull();
    // F-270: l'anteprima del foglio riporta subito ciò che si scrive; è decorativa per chi ascolta.
    const foglio = screen.getByText('RICHIAMO').closest('article');
    expect(foglio?.textContent).toContain('frammenti di vetro nella confezione da 250 g');
    expect(foglio?.parentElement?.getAttribute('aria-hidden')).toBe('true');
    // Promemoria e canali da spuntare, salvati con l'avviso.
    fireEvent.click(screen.getByLabelText(/Ho informato subito l’autorità sanitaria/));
    fireEvent.click(screen.getByLabelText('Cartelli nei punti vendita'));
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText('Avviso salvato.')).toBeTruthy();
    const salvato = corpi.find((c) => c.k.startsWith('PUT'))?.corpo as {
      promemoria: string[];
      canali: string[];
      campi: { lotto: string };
    };
    expect(salvato.promemoria).toEqual(['autorita']);
    expect(salvato.canali).toEqual(['cartellonistica']);
    expect(salvato.campi.lotto).toBe('RAV-1');
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });

  it('con foto e campi completi registra la stampa e apre la stampa del browser', async () => {
    const completi = {
      ...proposta,
      marchio: 'Laboratorio',
      pesoVolume: '250 g',
      motivo: 'Possibile presenza di frammenti di vetro nella confezione da 250 g',
      avvertenze: 'Non consumare; riportare al punto vendita. Numero verde 800 000 000.',
    };
    fetchFinto.mockReset();
    rispondi({ salvato: true });
    const stampa = vi.fn();
    vi.stubGlobal('print', stampa);
    await apriPagina(`/t/${T}/richiami/${R}/avviso/richiamo`);
    await screen.findByLabelText('Marchio del prodotto');
    for (const [etichetta, valore] of [
      ['Marchio del prodotto', completi.marchio],
      ['Descrizione peso/volume unità di vendita', completi.pesoVolume],
      ['Motivo del richiamo', completi.motivo],
      ['Avvertenze', completi.avvertenze],
    ] as const) {
      fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });
    }
    const pulsante = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Stampa o salva in PDF',
    });
    await waitFor(() => {
      expect(pulsante.disabled).toBe(false);
    });
    fireEvent.click(pulsante);
    await waitFor(() => {
      expect(stampa).toHaveBeenCalled();
    });
    expect(corpi.map((c) => c.k)).toEqual([`PUT /sedi/${S}/richiami/${R}/avvisi/richiamo`]);
    expect(
      fetchFinto.mock.calls.some(([u, i]) => i?.method === 'POST' && String(u).endsWith('/stampa')),
    ).toBe(true);
  });

  it('senza approvazione si legge soltanto; niente avviso per simulazioni e ritiri', async () => {
    rispondi({ approvazione: false, salvato: true });
    await apriPagina(`/t/${T}/richiami/${R}/avviso/richiamo`);
    expect(await screen.findByText(/serve l’approvazione sui richiami/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Lotto di produzione').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Salva' })).toBeNull();
    cleanup();
    fetchFinto.mockReset();
    rispondi({ consentito: false });
    await apriPagina(`/t/${T}/richiami/${R}/avviso/richiamo`);
    expect(await screen.findByText(/solo per i richiami al consumatore/)).toBeTruthy();
  });
});
