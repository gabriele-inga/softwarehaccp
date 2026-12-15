/** Disponibilità alla manipolazione (F-220): vista dell'addetto e del responsabile. */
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

const me = (ruolo: string) => ({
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
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
});
const contesto = (ruolo: string, configura: boolean) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo,
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      {
        livello: f === 'config_registri' ? (configura ? 'gestione' : 'lettura') : 'scrittura',
        approvazione: false,
      },
    ]),
  ),
  capacita: [],
  piano: 'base',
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

const A1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const A2 = 'a2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P2 = 'f2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const periodo = {
  id: P1,
  addettoId: A1,
  addetto: 'Mario Rossi',
  motivo: 'ferita_non_protetta',
  segnalataDaAddetto: false,
  dal: '2026-12-01',
  al: null,
  daCancellare: false,
};
const disponibilita = {
  impostazioni: { conservazioneGiorni: 30 },
  addetti: [
    { addettoId: A1, nome: 'Mario Rossi', inCorso: periodo },
    { addettoId: A2, nome: 'Eva Neri', inCorso: null },
  ],
  storico: [
    {
      ...periodo,
      id: P2,
      addettoId: A2,
      addetto: 'Eva Neri',
      motivo: 'sintomi_segnalati',
      segnalataDaAddetto: true,
      dal: '2026-10-01',
      al: '2026-10-03',
      daCancellare: true,
    },
  ],
};

function rispondi(ruolo: string, corpi: { k: string; corpo: unknown }[], mia: object) {
  fetchFinto.mockImplementation((url, init) => {
    const metodo = init?.method ?? 'GET';
    const k = `${metodo} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (metodo !== 'GET' && metodo !== 'DELETE')
      corpi.push({ k, corpo: JSON.parse(String(init?.body ?? '{}')) });
    if (metodo === 'DELETE') corpi.push({ k, corpo: null });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me(ruolo)),
      'GET /contesto': () => json(contesto(ruolo, false)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /personale/disponibilita': () => json(disponibilita),
      'GET /personale/disponibilita/mia': () => json(mia),
      'POST /personale/disponibilita': () => json({ ...periodo, id: P2, addettoId: A2 }, 201),
      [`POST /personale/disponibilita/${P1}/chiudi`]: () => json({ ...periodo, al: '2026-12-05' }),
      [`DELETE /personale/disponibilita/${P2}`]: () => new Response(null, { status: 204 }),
      'POST /personale/disponibilita/segnalazione': () =>
        json({ addetto: true, nonDisponibileDal: '2026-12-12' }, 201),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

describe('disponibilità alla manipolazione', () => {
  it('il responsabile segna, riammette e cancella; niente conservazione modificabile', async () => {
    const corpi: { k: string; corpo: unknown }[] = [];
    rispondi('responsabile_haccp', corpi, { addetto: false, nonDisponibileDal: null });
    await apriPagina(`/t/${T}/personale/disponibilita`);
    const personale = await screen.findByRole('region', { name: 'Personale' });
    expect(
      await within(personale).findByText(
        'Non disponibile dal 01/12/2026 · Ferita o lesione non protetta',
      ),
    ).toBeDefined();
    expect(screen.getByText(/non è collegato a un addetto/)).toBeDefined();
    expect(screen.getByText('30 giorni dopo la fine del periodo')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Modifica la conservazione' })).toBeNull();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Segna Eva Neri non disponibile' }));
    const modulo = await screen.findByRole('form', { name: 'Segna Eva Neri non disponibile' });
    fireEvent.change(within(modulo).getByLabelText('Motivo'), {
      target: { value: 'abbigliamento' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /personale/disponibilita')?.corpo).toMatchObject({
        addettoId: A2,
        motivo: 'abbigliamento',
      });
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Segna Mario Rossi di nuovo disponibile' }));
    const rientro = await screen.findByRole('form', {
      name: 'Segna Mario Rossi di nuovo disponibile',
    });
    fireEvent.change(within(rientro).getByLabelText('Di nuovo disponibile dal'), {
      target: { value: '2026-12-05' },
    });
    fireEvent.click(within(rientro).getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({
        k: `POST /personale/disponibilita/${P1}/chiudi`,
        corpo: { al: '2026-12-05' },
      });
    });

    expect(screen.getByText('Oltre la conservazione: da cancellare')).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    // F-270: cancellare un periodo chiede conferma nel pannello.
    fireEvent.click(screen.getByRole('button', { name: 'Cancella il periodo di Eva Neri' }));
    const conferma = await screen.findByRole('dialog', { name: 'Cancella il periodo' });
    expect(corpi.some((c) => c.k.startsWith('DELETE'))).toBe(false);
    fireEvent.click(within(conferma).getByRole('button', { name: 'Cancella' }));
    await waitFor(() => {
      expect(corpi).toContainEqual({ k: `DELETE /personale/disponibilita/${P2}`, corpo: null });
    });
  });

  it('il dipendente vede solo la propria disponibilità e segnala con conferma', async () => {
    const corpi: { k: string; corpo: unknown }[] = [];
    rispondi('dipendente', corpi, { addetto: true, nonDisponibileDal: null });
    await apriPagina(`/t/${T}/personale/disponibilita`);
    expect(await screen.findByText('Puoi manipolare alimenti.')).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Personale' })).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Segnalo che non posso manipolare alimenti' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sì, segnala' }));
    await waitFor(() => {
      expect(corpi.map((c) => c.k)).toEqual(['POST /personale/disponibilita/segnalazione']);
    });
  });
});
