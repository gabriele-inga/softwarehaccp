/** Moduli vuoti da stampare (F-165). */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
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

const PUNTO = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const MODREG = 'f2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const EXP = 'f3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const esportazione = (stato: string) => ({
  id: EXP,
  tipo: 'registro_vuoto',
  sedeId: S,
  dal: null,
  al: null,
  versione: null,
  stato,
  creatoIl: new Date().toISOString(),
  completatoIl: null,
  scadeIl: null,
  impronta: null,
  url: stato === 'completato' ? 'http://storage.test/foglio.pdf' : null,
});
let corpi: { k: string; corpo: unknown }[] = [];
let letture = 0;
function rispondi(exportLivello = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const ctx = {
      ...contesto,
      permessi: { ...contesto.permessi, export: { livello: exportLivello, approvazione: false } },
    };
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /modelli-documento': () =>
        json({
          modelli: [
            {
              id: 'scheda-tecnica-prodotto',
              origine: 'piattaforma',
              daModello: null,
              titolo: 'Scheda tecnica di prodotto (esempio)',
              descrizione: null,
              categoriaId: null,
              categoriaSuggerita: null,
              sezioni: [{ titolo: 'S', testo: null, campi: [] }],
              attivo: true,
            },
          ],
        }),
      [`GET /sedi/${S}/punti-controllo`]: () =>
        json({
          punti: [
            {
              id: PUNTO,
              sedeId: S,
              localeId: null,
              modelloId: MODREG,
              nome: 'Frigo 1',
              limiti: {},
              frequenza: null,
              apreNcAuto: false,
              gravitaNcId: null,
              azioniCorrettive: [],
              puntoCriticoCodice: null,
              qrToken: 'x'.repeat(32),
              attivo: true,
              configurato: true,
              valoriEsempio: false,
            },
          ],
        }),
      'POST /export': () => json(esportazione('in_coda'), 202),
      [`GET /export/${EXP}`]: () => {
        letture++;
        return json(esportazione(letture < 2 ? 'in_corso' : 'completato'));
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  letture = 0;
});

describe('moduli da stampare', () => {
  it('foglio vuoto del punto con le righe scelte; il link appare quando il PDF è pronto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/moduli`);
    await screen.findByRole('button', { name: 'Scarica vuoto il modulo Frigo 1' });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // F-270: in questa larghezza i filtri stanno nel pannellino «Filtri» della barra.
    fireEvent.click(screen.getByRole('button', { name: /^Filtri/ }));
    fireEvent.change(screen.getByLabelText('Righe per foglio'), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Scarica vuoto il modulo Frigo 1' }));
    expect(await screen.findByText('PDF in preparazione…')).toBeDefined();
    // F-237: il PDF si apre nel visualizzatore.
    expect(
      await screen.findByRole('button', { name: 'Apri il PDF' }, { timeout: 5000 }),
    ).toBeDefined();
    expect(corpi.find((c) => c.k === 'POST /export')?.corpo).toEqual({
      tipo: 'registro_vuoto',
      modelloRegistroId: MODREG,
      sedeId: S,
      puntoId: PUNTO,
      righe: 40,
    });
    expect(
      screen.getByRole('button', {
        name: 'Scarica vuoto il modulo Scheda tecnica di prodotto (esempio)',
      }),
    ).toBeDefined();
  });

  it('F-270: la ricerca filtra i due gruppi e dice quando non trova nulla', async () => {
    rispondi();
    await apriPagina(`/t/${T}/moduli`);
    await screen.findByRole('button', { name: 'Scarica vuoto il modulo Frigo 1' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca un modulo' }), {
      target: { value: 'frigo' },
    });
    expect(screen.getByRole('button', { name: 'Scarica vuoto il modulo Frigo 1' })).toBeDefined();
    const documenti = screen.getByRole('region', { name: 'Modelli di documento' });
    expect(within(documenti).queryByRole('button')).toBeNull();
    expect(within(documenti).getByText('Nessun modulo con questo nome.')).toBeDefined();
  });

  it('senza permesso di esportazione: avviso', async () => {
    rispondi('nessuno');
    await apriPagina(`/t/${T}/moduli`);
    expect(
      await screen.findByText('Per scaricare i moduli serve il permesso di esportazione.'),
    ).toBeDefined();
  });
});
