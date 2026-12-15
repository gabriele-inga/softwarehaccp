/** Formazione (F-059): attestati, nuovo attestato, sola lettura per il Dipendente. */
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

const A1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const AT1 = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const attestato = {
  id: AT1,
  addettoId: A1,
  addetto: 'Ahmed Karim',
  tipo: 'Corso alimentaristi',
  ente: 'Ente di esempio',
  rilasciatoIl: '2025-10-01',
  scadeIl: '2026-10-20',
  preavvisoGiorni: 30,
  fileId: null,
  attivo: true,
  statoScadenza: 'in_scadenza',
};
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(formazione = 'gestione', anagrafica = 'lettura') {
  const ctx = {
    ...contesto,
    permessi: {
      ...contesto.permessi,
      formazione: { livello: formazione, approvazione: false },
      anagrafica: { livello: anagrafica, approvazione: false },
    },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /formazione/attestati': () => json({ attestati: [attestato] }),
      'POST /formazione/attestati': () => json(attestato, 201),
      'GET /addetti': () =>
        json({
          addetti: [
            {
              id: A1,
              nome: 'Ahmed',
              cognome: 'Karim',
              mansione: null,
              sedi: [S],
              utente: null,
              attivo: true,
              dataCessazione: null,
            },
          ],
          responsabili: [],
        }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('formazione', () => {
  it('elenco con la scadenza e nuovo attestato', async () => {
    rispondi();
    await apriPagina(`/t/${T}/formazione`);
    expect(await screen.findByText('Ahmed Karim · Corso alimentaristi')).toBeDefined();
    expect(screen.getByText('in scadenza il 20/10/2026')).toBeDefined();
    // F-270: il modulo si apre nel pannello, l'elenco viene prima.
    expect(screen.queryByRole('form', { name: 'Nuovo attestato' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo attestato' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo attestato' });
    await within(modulo).findByRole('option', { name: 'Ahmed Karim' });
    fireEvent.change(within(modulo).getByLabelText('Addetto'), { target: { value: A1 } });
    fireEvent.change(within(modulo).getByLabelText('Tipo di corso'), {
      target: { value: 'Aggiornamento' },
    });
    fireEvent.change(within(modulo).getByLabelText('Rilasciato il'), {
      target: { value: '2026-09-01' },
    });
    fireEvent.change(within(modulo).getByLabelText('Scadenza (facoltativa)'), {
      target: { value: '2029-09-01' },
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi l’attestato' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /formazione/attestati')?.corpo).toEqual({
        addettoId: A1,
        tipo: 'Aggiornamento',
        ente: '',
        rilasciatoIl: '2026-09-01',
        scadeIl: '2029-09-01',
        preavvisoGiorni: null,
        fileId: null,
      });
    });
    expect(await screen.findByText('Attestato aggiunto.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ricerca e filtro per scadenza', async () => {
    rispondi();
    await apriPagina(`/t/${T}/formazione`);
    expect(await screen.findByText('1 attestato')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca persona o corso' }), {
      target: { value: 'giulia' },
    });
    expect(screen.getByText('Nessun attestato trovato.')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca persona o corso' }), {
      target: { value: 'karim' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: 'scaduto' } });
    expect(screen.getByText('Nessun attestato trovato.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Scadenza'), { target: { value: 'in_scadenza' } });
    expect(screen.getByText('Ahmed Karim · Corso alimentaristi')).toBeDefined();
  });

  it('il Dipendente vede i propri attestati senza modificarli', async () => {
    rispondi('lettura', 'nessuno');
    await apriPagina(`/t/${T}/formazione`);
    expect(await screen.findByText('I tuoi attestati di formazione.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo attestato' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Archivia/ })).toBeNull();
  });
});
