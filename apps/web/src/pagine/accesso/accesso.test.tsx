/** Pagine di accesso (F-010): login ok / errore generico / reset completato e affini. */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchFinto));
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const vuota = () => new Response(null, { status: 204 });
const errore = (status: number, codice: string, messaggio = 'x') =>
  json({ errore: { codice, messaggio } }, status);

const UTENTE = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'anna@esempio.it',
    nome: 'Anna',
    cognome: null,
    emailVerificata: false,
  },
};

/** Chiamate all'api di un percorso, con il corpo JSON. */
function chiamate(percorso: string) {
  return fetchFinto.mock.calls
    .filter(([url]) => String(url) === `/api/v1${percorso}`)
    .map(([, init]) => ({
      metodo: init?.method,
      corpo: init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined,
    }));
}

function compila(etichetta: string | RegExp, valore: string) {
  fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });
}

describe('accedi', () => {
  it('login ok: invia le credenziali e torna alla pagina richiesta', async () => {
    fetchFinto.mockImplementation((url) =>
      Promise.resolve(
        String(url).endsWith('/auth/login')
          ? json({ esito: 'accesso', ...UTENTE })
          : errore(401, 'NON_AUTENTICATO'),
      ),
    );
    const { router } = await apriPagina('/accedi?ritorno=%2Fregistri');
    compila('Email', ' Anna@Esempio.it ');
    compila('Password', 'una-password-lunga-1');
    fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/registri');
    });
    expect(chiamate('/auth/login')).toEqual([
      { metodo: 'POST', corpo: { email: 'anna@esempio.it', password: 'una-password-lunga-1' } },
    ]);
  });

  it('F-270: aprendo il software senza sessione basta un accesso solo', async () => {
    let dentro = false;
    const tenantId = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    fetchFinto.mockImplementation((url) => {
      const u = String(url);
      if (u.endsWith('/auth/login')) {
        dentro = true;
        return Promise.resolve(json({ esito: 'accesso', ...UTENTE }));
      }
      if (u === '/api/v1/me' && dentro) {
        const membership = {
          id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
          tenantId,
          ragioneSociale: 'Trattoria',
          statoTenant: 'attivo',
          ruolo: 'dipendente',
          tutteLeSedi: true,
          validoAl: null,
        };
        // Con un ritardo, come in rete: una risposta immediata nasconderebbe il difetto.
        return new Promise((pronta) =>
          setTimeout(() => {
            pronta(json({ ...UTENTE, membership: [membership] }));
          }, 30),
        );
      }
      return Promise.resolve(errore(dentro ? 404 : 401, dentro ? 'X' : 'NON_AUTENTICATO'));
    });
    const { router } = await apriPagina('/');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/accedi');
    });
    const passaggi: string[] = [];
    router.subscribe('onBeforeNavigate', (e) => passaggi.push(e.toLocation.pathname));
    compila('Email', 'anna@esempio.it');
    compila('Password', 'una-password-lunga-1');
    fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${tenantId}`);
    });
    // Mai di nuovo dalla pagina di accesso.
    expect(passaggi).toEqual(['/', `/t/${tenantId}`]);
  });

  it('mostra password (F-259): l’occhio mostra il testo scritto senza inviare, poi l’accesso lo nasconde', async () => {
    fetchFinto.mockImplementation((url) =>
      Promise.resolve(
        String(url).endsWith('/auth/login')
          ? json({ esito: 'accesso', ...UTENTE })
          : errore(401, 'NON_AUTENTICATO'),
      ),
    );
    await apriPagina('/accedi');
    const password = screen.getByLabelText('Password') as HTMLInputElement;
    expect(password.type).toBe('password');
    compila('Password', 'pasword-sbagliata');
    password.focus();
    const occhio = screen.getByRole('button', { name: 'Mostra password' });
    expect(occhio.getAttribute('aria-pressed')).toBe('false');
    fireEvent.mouseDown(occhio);
    fireEvent.click(occhio);
    expect(password.type).toBe('text');
    expect(password.value).toBe('pasword-sbagliata');
    expect(password.getAttribute('autocomplete')).toBe('current-password');
    expect(document.activeElement).toBe(password);
    expect(
      screen.getByRole('button', { name: 'Nascondi password' }).getAttribute('aria-pressed'),
    ).toBe('true');
    // Il clic sull'occhio non invia il modulo.
    expect(chiamate('/auth/login')).toEqual([]);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    compila('Email', 'anna@esempio.it');
    compila('Password', 'una-password-lunga-1');
    fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
    await waitFor(() => {
      expect(chiamate('/auth/login')).toHaveLength(1);
    });
    expect(password.type).toBe('password');
  });

  it('errore generico: credenziali rifiutate ⇒ messaggio unico, si resta sulla pagina', async () => {
    fetchFinto.mockResolvedValue(errore(401, 'CREDENZIALI_NON_VALIDE'));
    const { router } = await apriPagina('/accedi');
    compila('Email', 'anna@esempio.it');
    compila('Password', 'sbagliata');
    fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Email o password non corretti.',
    );
    expect(router.state.location.pathname).toBe('/accedi');
  });

  it('F-402: dopo alcuni errori avvisa dei tentativi rimasti; il blocco dice quanto attendere', async () => {
    fetchFinto.mockImplementation(() => Promise.resolve(errore(401, 'CREDENZIALI_NON_VALIDE')));
    await apriPagina('/accedi');
    compila('Email', 'anna@esempio.it');
    compila('Password', 'sbagliata');
    const prova = async (n: number) => {
      fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
      await waitFor(() => {
        expect(chiamate('/auth/login')).toHaveLength(n);
      });
    };
    for (let n = 1; n <= 4; n++) await prova(n);
    expect(screen.queryByText(/Ti restano/)).toBeNull();
    await prova(5);
    expect(
      await screen.findByText(
        'Ti restano 5 tentativi: poi l’accesso a questo account si blocca per 15 minuti.',
      ),
    ).toBeDefined();

    fetchFinto.mockImplementation(() =>
      Promise.resolve(
        json(
          {
            errore: {
              codice: 'ACCOUNT_BLOCCATO',
              messaggio: 'x',
              dettagli: { riprovaTraSecondi: 661 },
            },
          },
          429,
        ),
      ),
    );
    await prova(6);
    const avviso = await screen.findByRole('alert');
    expect(avviso.textContent).toContain('puoi riprovare tra 12 minuti');
    expect(within(avviso).getByRole('link', { name: 'recupera la password' })).toBeDefined();
    expect(screen.queryByText(/Ti restano/)).toBeNull();
  });

  it('campi vuoti ⇒ errori accanto ai campi, nessuna chiamata', async () => {
    await apriPagina('/accedi');
    fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
    expect(await screen.findByText('Email non valida')).toBeDefined();
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    expect(chiamate('/auth/login')).toEqual([]);
  });

  it('collegamenti a registrazione e recupero password', async () => {
    await apriPagina('/accedi');
    expect(screen.getByRole('link', { name: 'Password dimenticata?' }).getAttribute('href')).toBe(
      '/recupero-password',
    );
    expect(screen.getByRole('link', { name: 'Registrati' }).getAttribute('href')).toBe(
      '/registrati',
    );
  });
});

describe('accedi con l’email non confermata (F-406)', () => {
  it('spiega che cosa fare e rimanda il collegamento all’email scritta', async () => {
    fetchFinto.mockImplementation((url) => {
      const u = String(url);
      if (u.endsWith('/auth/login')) {
        return Promise.resolve(errore(403, 'EMAIL_NON_CONFERMATA'));
      }
      if (u.endsWith('/auth/email/reinvia')) return Promise.resolve(vuota());
      return Promise.resolve(errore(401, 'NON_AUTENTICATO'));
    });
    await apriPagina('/accedi');
    compila('Email', 'anna@esempio.it');
    compila('Password', 'una-password-lunga-1');
    fireEvent.click(screen.getByRole('button', { name: 'Accedi' }));
    expect(await screen.findByText(/conferma il tuo indirizzo email/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Rimanda l’email' }));
    expect(await screen.findByText(/ti abbiamo mandato un nuovo collegamento/)).toBeDefined();
    expect(chiamate('/auth/email/reinvia')).toEqual([
      { metodo: 'POST', corpo: { email: 'anna@esempio.it' } },
    ]);
  });
});

describe('registrati', () => {
  const INVITO = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde';

  it('F-406: dall’invito password troppo corta ⇒ errore locale; dati validi ⇒ si entra subito', async () => {
    fetchFinto.mockImplementation((url) =>
      Promise.resolve(
        String(url).endsWith('/auth/registrazione')
          ? json(UTENTE, 201)
          : String(url).endsWith('/me')
            ? json({ ...UTENTE, membership: [] })
            : errore(401, 'NON_AUTENTICATO'),
      ),
    );
    const { router } = await apriPagina(`/registrati?invito=${INVITO}`);
    compila('Nome', 'Anna');
    compila('Email', 'anna@esempio.it');
    compila('Password', 'corta');
    fireEvent.click(screen.getByRole('button', { name: 'Crea account' }));
    expect(await screen.findByText(/almeno 12 caratteri/)).toBeDefined();
    expect(chiamate('/auth/registrazione')).toEqual([]);

    compila('Password', 'una-password-lunga-1');
    fireEvent.click(screen.getByRole('button', { name: 'Crea account' }));
    // Nuovo account senza aziende ⇒ "Crea la tua azienda" (F-017, F-125).
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/crea-azienda');
    });
    expect(chiamate('/auth/registrazione')[0]?.corpo).toEqual({
      nome: 'Anna',
      email: 'anna@esempio.it',
      password: 'una-password-lunga-1',
      invito: INVITO,
    });
  });

  it('F-402, F-406: senza invito (account nuovo o già registrato) ⇒ messaggio neutro, si resta fuori', async () => {
    fetchFinto.mockImplementation(() => Promise.resolve(json({ esito: 'email_inviata' }, 201)));
    const { router } = await apriPagina('/registrati');
    compila('Nome', 'Anna');
    compila('Email', 'anna@esempio.it');
    compila('Password', 'una-password-lunga-1');
    fireEvent.click(screen.getByRole('button', { name: 'Crea account' }));
    expect(await screen.findByText(/Ti abbiamo mandato un’email/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Crea account' })).toBeNull();
    expect(router.state.location.pathname).toBe('/registrati');
  });
});

describe('recupero password', () => {
  it('invia la richiesta e mostra sempre lo stesso messaggio', async () => {
    fetchFinto.mockResolvedValue(vuota());
    await apriPagina('/recupero-password');
    compila('Email', 'anna@esempio.it');
    fireEvent.click(screen.getByRole('button', { name: 'Invia il collegamento' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Se l’indirizzo corrisponde/);
    expect(chiamate('/auth/password/recupero')).toEqual([
      { metodo: 'POST', corpo: { email: 'anna@esempio.it' } },
    ]);
  });
});

describe('nuova password', () => {
  const TOKEN = 'AbCdEfGhIjKlMnOp1234';

  it('reset completato: password nuova salvata con il token del link', async () => {
    fetchFinto.mockResolvedValue(vuota());
    await apriPagina(`/nuova-password?token=${TOKEN}`);
    compila('Nuova password', 'una-nuova-password-2');
    compila('Ripeti la nuova password', 'una-nuova-password-2');
    fireEvent.click(screen.getByRole('button', { name: 'Salva la nuova password' }));

    expect((await screen.findByRole('status')).textContent).toMatch(/Password aggiornata/);
    expect(chiamate('/auth/password/reimposta')).toEqual([
      { metodo: 'POST', corpo: { token: TOKEN, password: 'una-nuova-password-2' } },
    ]);
    expect(screen.getByRole('link', { name: 'Accedi' })).toBeDefined();
  });

  it('password e conferma hanno ognuna il suo occhio (F-259)', async () => {
    await apriPagina('/nuova-password?token=abcdefghijklmnop1234');
    const occhi = screen.getAllByRole('button', { name: 'Mostra password' });
    expect(occhi).toHaveLength(2);
    fireEvent.click(occhi[1] as HTMLElement);
    expect((screen.getByLabelText('Ripeti la nuova password') as HTMLInputElement).type).toBe(
      'text',
    );
    expect((screen.getByLabelText('Nuova password') as HTMLInputElement).type).toBe('password');
  });

  it('password diverse ⇒ errore locale, nessuna chiamata', async () => {
    await apriPagina(`/nuova-password?token=${TOKEN}`);
    compila('Nuova password', 'una-nuova-password-2');
    compila('Ripeti la nuova password', 'altra-password-diversa');
    fireEvent.click(screen.getByRole('button', { name: 'Salva la nuova password' }));
    expect(await screen.findByText('Le due password non coincidono.')).toBeDefined();
    expect(chiamate('/auth/password/reimposta')).toEqual([]);
  });

  it('collegamento scaduto o già usato ⇒ messaggio e invito a richiederne uno nuovo', async () => {
    fetchFinto.mockResolvedValue(errore(400, 'COLLEGAMENTO_NON_VALIDO'));
    await apriPagina(`/nuova-password?token=${TOKEN}`);
    compila('Nuova password', 'una-nuova-password-2');
    compila('Ripeti la nuova password', 'una-nuova-password-2');
    fireEvent.click(screen.getByRole('button', { name: 'Salva la nuova password' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/già stato usato/);
    expect(screen.getByRole('link', { name: 'Richiedi un nuovo collegamento' })).toBeDefined();
  });

  it('senza token nel link ⇒ nessun modulo', async () => {
    await apriPagina('/nuova-password');
    expect(screen.queryByRole('button', { name: 'Salva la nuova password' })).toBeNull();
    expect(screen.getByText(/Collegamento incompleto/)).toBeDefined();
  });
});

describe('verifica email', () => {
  it('conferma l’indirizzo all’apertura del link', async () => {
    fetchFinto.mockResolvedValue(json({ giaConfermata: false, accesso: true }));
    await apriPagina('/verifica-email?token=eyJhbGciOiJIUzI1NiJ9.abc.def');
    expect(
      (await screen.findByText('Indirizzo email confermato. Grazie!')).textContent,
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Vai all’inizio' })).toBeDefined();
    expect(chiamate('/auth/email/verifica')).toEqual([
      { metodo: 'POST', corpo: { token: 'eyJhbGciOiJIUzI1NiJ9.abc.def' } },
    ]);
  });

  it('F-402: link riaperto dopo la conferma ⇒ «era già confermato»', async () => {
    fetchFinto.mockResolvedValue(json({ giaConfermata: true, accesso: false }));
    await apriPagina('/verifica-email?token=eyJhbGciOiJIUzI1NiJ9.abc.def');
    expect(await screen.findByText(/era già confermato/)).toBeDefined();
    expect(screen.queryByText('Indirizzo email confermato. Grazie!')).toBeNull();
    expect(screen.getByRole('link', { name: 'Accedi' }).getAttribute('href')).toBe('/accedi');
  });

  it('F-406: confermato senza sessione aperta ⇒ «ora accedi»', async () => {
    fetchFinto.mockResolvedValue(json({ giaConfermata: false, accesso: false }));
    await apriPagina('/verifica-email?token=eyJhbGciOiJIUzI1NiJ9.abc.def');
    expect(await screen.findByText(/Ora accedi con email e password/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Accedi' })).toBeDefined();
  });

  it('link non valido ⇒ messaggio di errore', async () => {
    fetchFinto.mockResolvedValue(errore(400, 'COLLEGAMENTO_NON_VALIDO'));
    await apriPagina('/verifica-email?token=eyJhbGciOiJIUzI1NiJ9.abc.def');
    expect((await screen.findByRole('alert')).textContent).toMatch(/non è valido/);
  });
});
