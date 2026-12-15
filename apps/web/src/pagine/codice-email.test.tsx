/**
 * Verifica in due passaggi con codice via email nella web app (F-236): seconda fase del login,
 * reinvio, ritorno a email e password; scelta dei ruoli nelle impostazioni dell'azienda.
 */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchFinto));
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const errore = (status: number, codice: string) =>
  json({ errore: { codice, messaggio: 'x' } }, status);

const TENANT = '2b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
const UTENTE = {
  id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  email: 'anna@esempio.it',
  nome: 'Anna',
  cognome: null,
  emailVerificata: true,
};
const ME = {
  utente: UTENTE,
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: TENANT,
      ragioneSociale: 'Trattoria da Esempio',
      statoTenant: 'attivo',
      ruolo: 'admin',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
};

/** Risposte per "METODO percorso" (nuove a ogni chiamata); il resto fallisce come rete assente. */
function rispondi(mappa: Record<string, () => Response>) {
  fetchFinto.mockImplementation((url, init) => {
    const r = mappa[`${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '')}`];
    return r ? Promise.resolve(r()) : Promise.reject(new TypeError('non previsto'));
  });
}

const corpi = (metodo: string, percorso: string) =>
  fetchFinto.mock.calls
    .filter(([url, init]) => String(url) === `/api/v1${percorso}` && init?.method === metodo)
    .map(([, init]) => (init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined));

function compila(campo: string | RegExp, valore: string) {
  fireEvent.change(screen.getByLabelText(campo), { target: { value: valore } });
}

async function accedi() {
  compila('Email', 'anna@esempio.it');
  compila('Password', 'una-password-lunga-1');
  fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
  return screen.findByRole('heading', { level: 1, name: 'Verifica in due passaggi' });
}

describe('login con codice via email', () => {
  it('password giusta ⇒ chiede il codice ricevuto via email; codice giusto ⇒ entra', async () => {
    rispondi({
      'POST /auth/login': () => json({ esito: 'codice_richiesto' }),
      'POST /auth/codice/verifica': () => json({ esito: 'accesso', utente: UTENTE }),
      'GET /me': () => json(ME),
    });
    const { router } = await apriPagina('/accedi?ritorno=%2Fregistri');
    await accedi();
    expect(screen.getByText(/Inserisci il codice che ti abbiamo inviato via email/)).toBeDefined();
    const campo = screen.getByLabelText('Codice di 6 cifre');
    expect(campo.getAttribute('autocomplete')).toBe('one-time-code');
    expect(campo.getAttribute('inputmode')).toBe('numeric');
    // Il campo del codice è nuovo: non eredita l'email del passaggio precedente.
    expect((campo as HTMLInputElement).value).toBe('');

    // Validazione locale: niente richiesta con un codice incompleto.
    compila('Codice di 6 cifre', '123');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect(await screen.findByText('Il codice è di 6 cifre')).toBeDefined();
    expect(corpi('POST', '/auth/codice/verifica')).toEqual([]);

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    compila('Codice di 6 cifre', '048 213');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/registri');
    });
    expect(corpi('POST', '/auth/codice/verifica')).toEqual([{ codice: '048213' }]);
  });

  it('codice errato o scaduto ⇒ messaggio; reinvio ⇒ conferma', async () => {
    let risposta = () => errore(400, 'CODICE_NON_VALIDO');
    rispondi({
      'POST /auth/login': () => json({ esito: 'codice_richiesto' }),
      'POST /auth/codice/verifica': () => risposta(),
      'POST /auth/codice/reinvia': () => new Response(null, { status: 204 }),
    });
    await apriPagina('/accedi');
    await accedi();
    compila('Codice di 6 cifre', '000000');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Codice non valido o già usato/);

    risposta = () => errore(400, 'CODICE_SCADUTO');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect(await screen.findByText(/Il codice è scaduto/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Invia un nuovo codice' }));
    expect(await screen.findByText(/Ti abbiamo inviato un nuovo codice/)).toBeDefined();
    expect(screen.queryByText(/Il codice è scaduto/)).toBeNull();
    expect(corpi('POST', '/auth/codice/reinvia')).toHaveLength(1);
  });

  it('sfida scaduta o troppi tentativi ⇒ si torna a email e password', async () => {
    rispondi({
      'POST /auth/login': () => json({ esito: 'codice_richiesto' }),
      'POST /auth/codice/verifica': () => errore(401, 'SFIDA_NON_VALIDA'),
    });
    await apriPagina('/accedi');
    await accedi();
    compila('Codice di 6 cifre', '000000');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Accedi' })).toBeDefined();
    expect(screen.getByRole('alert').textContent).toMatch(/accedi di nuovo/);
  });

  it('“Accedi con un altro account” torna al modulo di accesso', async () => {
    rispondi({ 'POST /auth/login': () => json({ esito: 'codice_richiesto' }) });
    await apriPagina('/accedi');
    await accedi();
    fireEvent.click(screen.getByRole('button', { name: 'Accedi con un altro account' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Accedi' })).toBeDefined();
  });

  it('profilo a sezioni: chi sei, le tue aziende e il cambio della password via email', async () => {
    rispondi({
      'GET /me': () => json(ME),
      'POST /auth/password/recupero': () => new Response(null, { status: 204 }),
    });
    await apriPagina('/profilo');
    // F-264: l'email compare una volta sola (la cercano anche gli E2E).
    expect(await screen.findByText('anna@esempio.it')).toBeDefined();
    const account = screen.getByRole('region', { name: 'Il tuo account' });
    expect(within(account).getByText('Trattoria da Esempio')).toBeDefined();
    expect(within(account).getByText('Amministratore')).toBeDefined();
    const indice = screen.getByRole('navigation', { name: 'Sezioni del profilo' });
    expect(
      within(indice)
        .getAllByRole('link')
        .map((l) => l.getAttribute('href')),
    ).toEqual([
      '#profilo-accesso',
      '#profilo-aspetto',
      '#profilo-notifiche',
      '#profilo-accessi',
      '#profilo-dati',
    ]);
    for (const ancora of ['accesso', 'aspetto', 'notifiche', 'accessi', 'dati']) {
      expect(document.getElementById(`profilo-${ancora}`)).not.toBeNull();
    }

    // M-07: il collegamento per cambiare la password parte con l'email della sessione.
    const accesso = screen.getByRole('region', { name: 'Password e accesso' });
    fireEvent.click(within(accesso).getByRole('button', { name: 'Mandami il collegamento' }));
    expect(await within(accesso).findByText(/^Email inviata\./)).toBeDefined();
    expect(corpi('POST', '/auth/password/recupero')).toEqual([{ email: 'anna@esempio.it' }]);
    expect(within(accesso).queryByRole('button', { name: 'Mandami il collegamento' })).toBeNull();
  });

  it('profilo: se l’invio del collegamento fallisce resta il pulsante e si vede l’errore', async () => {
    rispondi({
      'GET /me': () => json(ME),
      'POST /auth/password/recupero': () => errore(429, 'troppe_richieste'),
    });
    await apriPagina('/profilo');
    const accesso = await screen.findByRole('region', { name: 'Password e accesso' });
    fireEvent.click(within(accesso).getByRole('button', { name: 'Mandami il collegamento' }));
    expect(await within(accesso).findByRole('alert')).toBeDefined();
    expect(within(accesso).getByRole('button', { name: 'Mandami il collegamento' })).toBeDefined();
    expect(within(accesso).queryByText(/^Email inviata\./)).toBeNull();
  });

  it('nel profilo non c’è più nulla della TOTP', async () => {
    rispondi({ 'GET /me': () => json(ME) });
    await apriPagina('/profilo');
    expect(await screen.findByText('anna@esempio.it')).toBeDefined();
    expect(screen.queryByText(/codici di backup/i)).toBeNull();
    expect(screen.queryByText(/app di autenticazione/i)).toBeNull();
  });
});

describe('impostazioni dell’azienda', () => {
  const contesto = (livello: string) => ({
    membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    statoTenant: 'attivo',
    soloLettura: false,
    ruolo: livello === 'gestione' ? 'admin' : 'responsabile_haccp',
    sedi: '*',
    permessi: Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione: false }])),
    capacita: [],
    piano: 'base',
    funzioni: [],
    limiti: { sedi: 1, storageGb: 5 },
  });
  const azienda = {
    id: TENANT,
    ragioneSociale: 'Trattoria da Esempio',
    piva: null,
    codiceFiscale: null,
    tipologiaAttivita: null,
    logoFileId: null,
    stato: 'attivo',
  };
  const t = `/t/${TENANT}`;

  it('l’Amministratore sceglie i ruoli che ricevono il codice', async () => {
    rispondi({
      'GET /me': () => json(ME),
      [`GET ${t}/contesto`]: () => json(contesto('gestione')),
      [`GET ${t}/azienda`]: () => json(azienda),
      [`GET ${t}/azienda/verifica-accesso`]: () => json({ ruoli: [] }),
      [`PUT ${t}/azienda/verifica-accesso`]: () => json({ ruoli: ['admin', 'consulente'] }),
    });
    await apriPagina(`${t}/impostazioni/azienda`);
    expect(await screen.findByText(/nessun ruolo riceve il codice/)).toBeDefined();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Consulente' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Amministratore' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salva la scelta' }));
    expect(await screen.findByText(/Scelta salvata/)).toBeDefined();
    expect(corpi('PUT', `${t}/azienda/verifica-accesso`)).toEqual([
      { ruoli: ['admin', 'consulente'] },
    ]);
    expect((screen.getByRole('checkbox', { name: 'Consulente' }) as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it('senza gestione delle persone la scelta è solo in lettura', async () => {
    rispondi({
      'GET /me': () => json(ME),
      [`GET ${t}/contesto`]: () => json(contesto('lettura')),
      [`GET ${t}/azienda`]: () => json(azienda),
      [`GET ${t}/azienda/verifica-accesso`]: () => json({ ruoli: ['admin'] }),
    });
    await apriPagina(`${t}/impostazioni/azienda`);
    const casella = (await screen.findByRole('checkbox', {
      name: 'Amministratore',
    })) as HTMLInputElement;
    expect(casella.checked).toBe(true);
    expect(casella.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Salva la scelta' })).toBeNull();
    expect(screen.getByText(/Solo l’Amministratore/)).toBeDefined();
  });
});
