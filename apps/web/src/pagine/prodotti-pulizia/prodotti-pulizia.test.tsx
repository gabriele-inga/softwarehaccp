/** Prodotti di pulizia (F-225): anagrafica, dosaggi e scheda; prodotto e verifica nel piano. */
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
  dueFattori: { richiesta: false, attiva: false },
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

const PR1 = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PR2 = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FILE = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
// ESEMPIO – valore dimostrativo: dosaggio e tempo di contatto vengono dalla scheda tecnica.
const sgrassante = {
  id: PR1,
  nome: 'Sgrassante alcalino',
  tipo: 'detergente',
  dosaggio: '20 ml per litro',
  tempoContattoMinuti: 5,
  risciacquo: true,
  schedaFileId: FILE,
  note: null,
  attivo: true,
};
const vecchio = {
  ...sgrassante,
  id: PR2,
  nome: 'Vecchio sanificante',
  tipo: 'sanificante',
  dosaggio: null,
  tempoContattoMinuti: null,
  risciacquo: null,
  schedaFileId: null,
  attivo: false,
};
const voce = {
  id: 'c1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  attivita: 'pulizia',
  superficie: 'Tagliere',
  localeId: null,
  locale: null,
  prodotto: null,
  prodottoId: PR1,
  prodottoAnagrafica: sgrassante,
  metodo: null,
  verifica: 'Controllo visivo',
  puntoId: P1,
  attivo: true,
  configurato: true,
};

let corpi: { k: string; corpo: Record<string, unknown> }[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, config_registri: { livello, approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as Record<string, unknown> });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /prodotti-pulizia': () => json({ prodotti: [sgrassante, vecchio] }),
      'POST /prodotti-pulizia': () => json({ ...sgrassante, ...corpi.at(-1)?.corpo, id: PR2 }, 201),
      [`PATCH /prodotti-pulizia/${PR1}`]: () => json({ ...sgrassante, ...corpi.at(-1)?.corpo }),
      [`GET /file/${FILE}/download`]: () =>
        json({ url: 'https://archivio.example/scheda.pdf', scadeIl: new Date().toISOString() }),
      [`GET /sedi/${S}/piano-pulizie`]: () => json({ voci: [voce] }),
      [`GET /sedi/${S}/locali`]: () => json({ locali: [] }),
      [`POST /sedi/${S}/piano-pulizie`]: () => json(voce, 201),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('prodotti di pulizia', () => {
  it('elenco con dosaggio, contatto, risciacquo e scheda; nuovo prodotto e disattivazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/prodotti-pulizia`);
    expect(await screen.findByText('Sgrassante alcalino')).toBeDefined();
    expect(
      screen.getByText('Dosaggio: 20 ml per litro · Contatto: 5 minuti · Risciacquo previsto'),
    ).toBeDefined();
    expect(await screen.findByRole('button', { name: 'Scheda del prodotto' })).toBeDefined();
    expect(screen.getByText('Vecchio sanificante · Disattivato')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // F-270: il modulo si apre da «Nuovo prodotto» e si chiude dopo il salvataggio.
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo prodotto' }));
    const nuovo = await screen.findByRole('form', { name: 'Nuovo prodotto' });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Aggiungi il prodotto' }));
    expect(await within(nuovo).findByText('Campo obbligatorio')).toBeDefined();
    fireEvent.change(within(nuovo).getByLabelText('Nome commerciale'), {
      target: { value: 'Sanificante cloro' },
    });
    fireEvent.change(within(nuovo).getByLabelText('Tipo'), { target: { value: 'sanificante' } });
    fireEvent.change(within(nuovo).getByLabelText('Tempo di contatto in minuti'), {
      target: { value: '10' },
    });
    fireEvent.change(within(nuovo).getByLabelText('Risciacquo dopo l’uso'), {
      target: { value: 'si' },
    });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Aggiungi il prodotto' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /prodotti-pulizia')?.corpo).toEqual({
        nome: 'Sanificante cloro',
        tipo: 'sanificante',
        dosaggio: '',
        tempoContattoMinuti: 10,
        risciacquo: true,
        schedaFileId: null,
        note: '',
      });
    });
    expect(await screen.findByText('Prodotto salvato.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Disattiva Sgrassante alcalino' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /prodotti-pulizia/${PR1}`)?.corpo).toEqual({
        attivo: false,
      });
    });
  });

  it('senza gestione si legge soltanto', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/prodotti-pulizia`);
    expect(await screen.findByText('Sgrassante alcalino')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo prodotto' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Disattiva/ })).toBeNull();
  });

  it('piano pulizie: prodotto dall’elenco con i suoi dati e la verifica', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/piano-pulizie`);
    expect(await screen.findByText('Prodotto: Sgrassante alcalino')).toBeDefined();
    expect(screen.getByText('Verifica: Controllo visivo')).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova voce del piano' }));
    const nuova = await screen.findByRole('form', { name: 'Nuova voce del piano' });
    const scelta = within(nuova).getByLabelText('Prodotto dall’elenco');
    await within(nuova).findByRole('option', { name: 'Sgrassante alcalino · Detergente' });
    // I prodotti disattivati non si propongono per le voci nuove.
    expect(within(nuova).queryByRole('option', { name: /Vecchio sanificante/ })).toBeNull();
    fireEvent.change(within(nuova).getByLabelText('Superficie o attrezzatura'), {
      target: { value: 'Banco' },
    });
    fireEvent.change(scelta, { target: { value: PR1 } });
    fireEvent.change(
      within(nuova).getByLabelText('Verifica dell’efficacia (es. controllo visivo)'),
      {
        target: { value: 'Controllo visivo' },
      },
    );
    fireEvent.click(within(nuova).getByRole('button', { name: 'Aggiungi la voce' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/piano-pulizie`)?.corpo).toMatchObject({
        superficie: 'Banco',
        prodottoId: PR1,
        verifica: 'Controllo visivo',
      });
    });
  });
});
