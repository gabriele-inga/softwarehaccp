/** Verifica in due passaggi nella web app (F-011): seconda fase del login e attivazione. */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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

const UTENTE = {
  id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  email: 'anna@esempio.it',
  nome: 'Anna',
  cognome: null,
  emailVerificata: true,
};
const me = (richiesta: boolean, attiva: boolean) => ({
  utente: UTENTE,
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: '2b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      ragioneSociale: 'Trattoria da Esempio',
      statoTenant: 'attivo',
      ruolo: 'admin',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta, attiva },
});

/** Risposte per percorso (nuove a ogni chiamata); il resto fallisce come rete assente. */
function rispondi(mappa: Record<string, () => Response>) {
  fetchFinto.mockImplementation((url) => {
    const r = mappa[String(url).replace('/api/v1', '')];
    return r ? Promise.resolve(r()) : Promise.reject(new TypeError('non previsto'));
  });
}

const corpi = (percorso: string) =>
  fetchFinto.mock.calls
    .filter(([url]) => String(url) === `/api/v1${percorso}`)
    .map(([, init]) => (init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined));

function compila(campo: string | HTMLElement, valore: string) {
  const el = typeof campo === 'string' ? screen.getByLabelText(campo) : campo;
  fireEvent.change(el, { target: { value: valore } });
}

async function accedi() {
  compila('Email', 'anna@esempio.it');
  compila('Password', 'una-password-lunga-1');
  fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
}

describe('login in due fasi', () => {
  it('password corretta ⇒ chiede il codice; codice valido ⇒ entra', async () => {
    rispondi({
      '/auth/login': () => json({ esito: 'codice_richiesto' }),
      '/auth/2fa/verifica': () =>
        json({ esito: 'accesso', utente: UTENTE, attivaDueFattori: false }),
      '/me': () => json(me(true, true)),
    });
    const { router } = await apriPagina('/accedi?ritorno=%2Fregistri');
    await accedi();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Verifica in due passaggi' }),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect(await screen.findByText('Codice non valido')).toBeDefined();
    expect(corpi('/auth/2fa/verifica')).toEqual([]);

    compila('Codice', '123 456');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/registri');
    });
    expect(corpi('/auth/2fa/verifica')).toEqual([{ codice: '123456' }]);
  });

  it('codice errato ⇒ messaggio; sfida scaduta ⇒ si torna a email e password', async () => {
    let risposta = () => errore(400, 'CODICE_NON_VALIDO');
    rispondi({
      '/auth/login': () => json({ esito: 'codice_richiesto' }),
      '/auth/2fa/verifica': () => risposta(),
    });
    await apriPagina('/accedi');
    await accedi();
    await screen.findByLabelText('Codice');
    compila('Codice', '000000');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Codice non valido o già usato/);

    risposta = () => errore(401, 'SFIDA_NON_VALIDA');
    fireEvent.click(screen.getByRole('button', { name: 'Verifica' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Accedi' })).toBeDefined();
    expect(screen.getByRole('alert').textContent).toMatch(/accedi di nuovo/);
  });

  it('Admin senza 2FA ⇒ portato all’attivazione', async () => {
    rispondi({
      '/auth/login': () => json({ esito: 'accesso', utente: UTENTE, attivaDueFattori: true }),
      '/me': () => json(me(true, false)),
    });
    const { router } = await apriPagina('/accedi?ritorno=%2Fregistri');
    await accedi();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/due-fattori');
    });
  });
});

describe('attivazione', () => {
  it('QR, primo codice, codici di backup mostrati una volta', async () => {
    rispondi({
      '/me': () => json(me(true, false)),
      '/auth/2fa/attiva': () =>
        json({ segreto: 'ABCD EFGH', uri: 'otpauth://totp/x', qrSvg: '<svg></svg>' }),
      '/auth/2fa/conferma': () => json({ codiciBackup: ['abcde-fghjk', 'mnpqr-stuvw'] }),
    });
    await apriPagina('/due-fattori');
    expect(await screen.findByText(/è obbligatoria/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Attiva' }));

    const qr = await screen.findByRole('img', { name: /Codice QR/ });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    expect(screen.getByText('ABCD EFGH')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    compila('Codice dell’app', '654321');
    fireEvent.click(screen.getByRole('button', { name: 'Conferma' }));
    expect(await screen.findByText('abcde-fghjk')).toBeDefined();
    expect(corpi('/auth/2fa/conferma')).toEqual([{ codice: '654321' }]);
  });

  it('chi deve attivarla viene portato alla pagina da qualsiasi sezione', async () => {
    rispondi({ '/me': () => json(me(true, false)) });
    const { router } = await apriPagina('/registri');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/due-fattori');
    });
  });

  it('attiva e non obbligatoria ⇒ dal profilo si può disattivare con un codice', async () => {
    rispondi({
      '/me': () => json(me(false, true)),
      '/auth/2fa/disattiva': () => new Response(null, { status: 204 }),
    });
    await apriPagina('/due-fattori');
    fireEvent.click(await screen.findByRole('link', { name: 'Gestiscila dal tuo profilo' }));
    compila(await screen.findByLabelText('Codice'), '111111');
    fireEvent.click(screen.getByRole('button', { name: /Disattiva la verifica/ }));
    await waitFor(() => {
      expect(corpi('/auth/2fa/disattiva')).toEqual([{ codice: '111111' }]);
    });
  });

  it('profilo (F-130): nuovi codici di backup mostrati una volta; obbligatoria ⇒ niente disattiva', async () => {
    rispondi({
      '/me': () => json(me(true, true)),
      '/auth/2fa/codici-backup': () => json({ codiciBackup: ['aaaa-bbbb', 'cccc-dddd'] }),
    });
    await apriPagina('/profilo');
    expect(screen.queryByRole('button', { name: /Disattiva la verifica/ })).toBeNull();
    compila(await screen.findByLabelText('Codice dell’app o di backup'), '222222');
    fireEvent.click(screen.getByRole('button', { name: 'Genera nuovi codici' }));
    expect(await screen.findByText('aaaa-bbbb')).toBeDefined();
    expect(corpi('/auth/2fa/codici-backup')).toEqual([{ codice: '222222' }]);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});
