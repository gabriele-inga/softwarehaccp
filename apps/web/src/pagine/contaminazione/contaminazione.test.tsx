/** Contaminazione crociata (F-321): elenco della sede, pulizia richiesta per gli allergeni, salvataggio, accessibilità. */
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
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Giulia',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Pasticceria',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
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
  nome: 'Laboratorio',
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
const RIGA = 'e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const VOCE = 'e6000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const riga = {
  id: RIGA,
  sedeId: S,
  sorgente: 'Carne cruda',
  destinazione: 'Verdure cotte',
  tipo: 'crudo_cotto',
  allergeni: [],
  categoriaPericolo: 'biologico',
  misure: ['utensili_dedicati', 'separazione_spaziale'],
  descrizioneMisure: 'Taglieri rossi per la carne',
  responsabile: 'Capo cuoco',
  vocePulizia: { id: VOCE, superficie: 'Taglieri' },
  attiva: true,
};
let corpi: unknown[] = [];

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body) corpi.push(JSON.parse(String(init.body)));
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/contaminazioni`]: () => json({ righe: [riga] }),
      [`GET /sedi/${S}/piano-pulizie`]: () => json({ voci: [] }),
      [`POST /sedi/${S}/contaminazioni`]: () =>
        json({ ...riga, id: VOCE, tipo: 'allergene', vocePulizia: null }, 201),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

beforeEach(() => {
  corpi = [];
});

describe('contaminazione crociata (F-321)', () => {
  it('elenco, pulizia richiesta per gli allergeni condivisi, salvataggio', async () => {
    rispondi();
    await apriPagina(`/t/${T}/contaminazione`);
    expect(
      await screen.findByRole('heading', { name: 'Carne cruda → Verdure cotte' }),
    ).toBeDefined();
    expect(screen.getByText('Piano pulizie: Taglieri')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Scarica la matrice in PDF' })).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Nuova coppia' }));
    await screen.findByRole('form', { name: 'Nuova coppia' });
    fireEvent.change(screen.getByLabelText('Sorgente'), { target: { value: 'Farina' } });
    fireEvent.change(screen.getByLabelText('Destinazione'), {
      target: { value: 'Piatti senza glutine' },
    });
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'allergene' } });
    fireEvent.click(screen.getByLabelText('Cereali contenenti glutine'));
    fireEvent.click(screen.getByLabelText('Separazione temporale'));
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.click(screen.getByLabelText('Pulizia e controllo dei residui'));
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({
        sorgente: 'Farina',
        destinazione: 'Piatti senza glutine',
        tipo: 'allergene',
        categoriaPericolo: 'allergene',
        allergeni: ['glutine'],
        misure: ['separazione_temporale', 'pulizia'],
        descrizioneMisure: null,
        responsabile: null,
        vocePuliziaId: null,
      });
    });
  });
});
