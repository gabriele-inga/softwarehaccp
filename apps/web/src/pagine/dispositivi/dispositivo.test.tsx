/** Tablet condiviso (F-022): abbinamento, "Chi sei?", PIN. */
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

const OP = 'd1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let abbinato = false;
/** Il server rifiuta il codice di abbinamento (collaudo M-11). */
let codiceRifiutato = false;
let corpi: { k: string; corpo: unknown }[] = [];
let livelloUtenti = 'scrittura';
const D1 = 'd2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const tablet = {
  id: D1,
  sedeId: S,
  nome: 'Tablet cucina',
  stato: 'abbinato',
  abbinatoIl: '2026-12-01T10:00:00.000Z',
  ultimoAccessoIl: null,
};
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const corpo = init?.body ? (JSON.parse(String(init.body)) as { pin?: string }) : null;
    if (corpo || k.endsWith('/revoca')) corpi.push({ k, corpo });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () =>
        json({
          ...contesto,
          permessi: {
            ...contesto.permessi,
            utenti: { livello: livelloUtenti, approvazione: false },
          },
        }),
      'GET /dispositivi': () => json({ dispositivi: [tablet] }),
      [`POST /sedi/${S}/dispositivi`]: () =>
        json(
          {
            dispositivo: { ...tablet, id: OP, nome: 'Tablet sala', stato: 'da_abbinare' },
            codice: 'WXYZ2345',
            codiceScadeIl: '2026-12-16T10:00:00.000Z',
          },
          201,
        ),
      [`POST /dispositivi/${D1}/revoca`]: () => json({ ...tablet, stato: 'revocato' }),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /dispositivi/utenti': () =>
        abbinato
          ? json({
              dispositivo: { azienda: 'Trattoria', sede: 'Via Roma 1', nome: 'Tablet cucina' },
              operatori: [{ utenteId: OP, nome: 'Ahmed Karim' }],
            })
          : json({ errore: { codice: 'DISPOSITIVO_NON_ABBINATO', messaggio: 'x' } }, 401),
      'POST /dispositivi/abbina': () => {
        if (codiceRifiutato)
          return json(
            { errore: { codice: 'CODICE_NON_VALIDO', messaggio: 'Codice non valido o scaduto' } },
            422,
          );
        abbinato = true;
        return json({ azienda: 'Trattoria', sede: 'Via Roma 1', nome: 'Tablet cucina' });
      },
      'POST /dispositivi/login-pin': () =>
        corpo?.pin === '1234'
          ? json({ tenantId: T, nome: 'Ahmed Karim' })
          : json({ errore: { codice: 'PIN_NON_VALIDO', messaggio: 'x' } }, 401),
    };
    const g = mappa[k];
    return g
      ? Promise.resolve(g())
      : Promise.resolve(json({ errore: { codice: 'NON_TROVATO', messaggio: 'x' } }, 404));
  });
}
beforeEach(() => {
  abbinato = false;
  codiceRifiutato = false;
  livelloUtenti = 'scrittura';
  corpi = [];
});

describe('tablet condiviso', () => {
  it('abbinamento con il codice, scelta del nome, PIN errato e poi corretto', async () => {
    rispondi();
    const { router } = await apriPagina('/dispositivo');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Abbina questo dispositivo' }),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText('Codice di abbinamento'), {
      target: { value: 'abcd-2345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abbina il dispositivo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ahmed Karim' }));
    expect(localStorage.getItem('haccp.dispositivo')).toBe('1');
    expect(corpi[0]).toEqual({ k: 'POST /dispositivi/abbina', corpo: { codice: 'abcd-2345' } });
    fireEvent.change(screen.getByLabelText('PIN (4–6 cifre)'), { target: { value: '0000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entra' }));
    expect(await screen.findByText('Nome o PIN non corretti.')).toBeDefined();
    expect(router.state.location.pathname).toBe('/dispositivo');
    fireEvent.change(screen.getByLabelText('PIN (4–6 cifre)'), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entra' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}`);
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('codice incompleto fermato sul campo; codice rifiutato con un messaggio chiaro (collaudo M-11)', async () => {
    rispondi();
    await apriPagina('/dispositivo');
    const campo = await screen.findByLabelText('Codice di abbinamento');
    fireEvent.change(campo, { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abbina il dispositivo' }));
    expect(await screen.findByText(/Il codice è fatto di 8 caratteri/)).toBeDefined();
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect(corpi).toEqual([]);

    codiceRifiutato = true;
    fireEvent.change(campo, { target: { value: 'ABCD-2345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abbina il dispositivo' }));
    expect(await screen.findByText('Codice sbagliato, già usato o scaduto.')).toBeDefined();
    expect(screen.getByRole('alert').textContent).toMatch(
      /crea un nuovo codice in Impostazioni › Dispositivi condivisi/,
    );
    expect(screen.queryByText('L’operazione non è consentita nello stato attuale.')).toBeNull();
  });
});

describe('gestione dei dispositivi (F-270)', () => {
  it('elenco, nuovo dispositivo nel pannello con il codice in pagina, revoca con conferma', async () => {
    livelloUtenti = 'gestione';
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/dispositivi`);
    expect(await screen.findByText('Tablet cucina')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo dispositivo' }));
    const modulo = await screen.findByRole('form', { name: 'Nuovo dispositivo' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Crea e mostra il codice' }));
    expect(within(modulo).getByText('Scrivi il nome del dispositivo.')).toBeDefined();
    fireEvent.change(within(modulo).getByLabelText('Nome del dispositivo'), {
      target: { value: 'Tablet sala' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Crea e mostra il codice' }));
    // Il pannello si chiude, il codice da digitare sul tablet resta in vista.
    expect(await screen.findByText('WXYZ2345')).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revoca Tablet cucina' }));
    const conferma = await screen.findByRole('dialog', { name: 'Revoca il dispositivo' });
    expect(corpi.map((c) => c.k)).toEqual([`POST /sedi/${S}/dispositivi`]);
    fireEvent.click(within(conferma).getByRole('button', { name: 'Revoca il dispositivo' }));
    expect(await screen.findByText('Tablet cucina revocato.')).toBeDefined();
    expect(corpi.at(-1)?.k).toBe(`POST /dispositivi/${D1}/revoca`);
  });

  it('senza gestione si legge soltanto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/dispositivi`);
    expect(await screen.findByText('Tablet cucina')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo dispositivo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revoca Tablet cucina' })).toBeNull();
  });
});
