/** Verifica email e recupero password con link monouso a scadenza (F-010), su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../test/app-test.js';

const { app, admin, email: accodate, chiudi } = creaAppTest();
afterAll(chiudi);

const PASSWORD = 'una-password-lunga-1';
const NUOVA = 'una-nuova-password-2';

function post(url: string, payload: unknown, cookie?: string) {
  return app.inject({
    method: 'POST',
    url: `/api/v1${url}`,
    headers: { ...CSRF, ...(cookie ? { cookie } : {}) },
    payload: payload as Record<string, unknown>,
  });
}

async function registrato() {
  const email = `rec-${randomUUID().slice(0, 8)}@esempio.test`;
  const res = await post('/auth/registrazione', { email, password: PASSWORD, nome: 'Anna' });
  expect(res.statusCode).toBe(201);
  const id = res.json<{ utente: { id: string } }>().utente.id;
  return { id, email, cookie: cookieDi(res) };
}

/** Token dell'ultima email accodata per l'utente con quel modello. */
function tokenDi(utenteId: string, modello: string): string {
  const job = accodate
    .filter((j) => j.modello === modello)
    .filter((j) => j.destinatario.tipo === 'utente' && j.destinatario.utenteId === utenteId)
    .at(-1);
  const token = job?.parametri?.['token'];
  if (!token) throw new Error(`nessuna email ${modello} per ${utenteId}`);
  return token;
}

describe('verifica email', () => {
  it('la registrazione accoda il link; il link conferma l’indirizzo', async () => {
    const u = await registrato();
    const token = tokenDi(u.id, 'verifica_email');
    // Nella coda solo id utente e token: mai l'indirizzo.
    expect(JSON.stringify(accodate)).not.toContain(u.email);

    const prima = await post('/auth/email/verifica', { token });
    expect(prima.statusCode).toBe(200);
    expect(prima.json()).toEqual({ giaConfermata: false });
    const [r] = await admin<{ email_verificata: boolean }[]>`
      select email_verificata from utente where id = ${u.id}`;
    expect(r?.email_verificata).toBe(true);
    // F-402 (B-29): lo stesso link riaperto dice che l'indirizzo era già confermato.
    const ancora = await post('/auth/email/verifica', { token });
    expect(ancora.statusCode).toBe(200);
    expect(ancora.json()).toEqual({ giaConfermata: true });
  });

  it('token non valido o manomesso ⇒ 400 COLLEGAMENTO_NON_VALIDO', async () => {
    const u = await registrato();
    const token = tokenDi(u.id, 'verifica_email');
    for (const t of [`${token.slice(0, -4)}abcd`, 'x'.repeat(40)]) {
      const res = await post('/auth/email/verifica', { token: t });
      expect(res.statusCode).toBe(400);
      expect(res.json<{ errore: { codice: string } }>().errore.codice).toBe(
        'COLLEGAMENTO_NON_VALIDO',
      );
    }
    expect((await post('/auth/email/verifica', { token: 'corto' })).statusCode).toBe(400);
  });
});

describe('reinvio del link di verifica (F-129)', () => {
  it('accoda di nuovo il link di verifica, che conferma l’indirizzo', async () => {
    const u = await registrato();
    const diUtente = () =>
      accodate.filter(
        (j) =>
          j.modello === 'verifica_email' &&
          j.destinatario.tipo === 'utente' &&
          j.destinatario.utenteId === u.id,
      ).length;
    expect(diUtente()).toBe(1);
    expect((await post('/auth/email/reinvia', {}, u.cookie)).statusCode).toBe(204);
    expect(diUtente()).toBe(2);
    const token = tokenDi(u.id, 'verifica_email');
    expect((await post('/auth/email/verifica', { token })).statusCode).toBe(200);
  });

  it('limita i reinvii ravvicinati dello stesso utente', async () => {
    const u = await registrato();
    expect((await post('/auth/email/reinvia', {}, u.cookie)).statusCode).toBe(204);
    const conteggio = accodate.length;
    const res = await post('/auth/email/reinvia', {}, u.cookie);
    expect(res.statusCode).toBe(429);
    expect(res.json<{ errore: { codice: string } }>().errore.codice).toBe('TROPPE_RICHIESTE');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(accodate.length).toBe(conteggio);
  });

  it('email già verificata ⇒ 409 e nessuna email', async () => {
    const u = await registrato();
    await post('/auth/email/verifica', { token: tokenDi(u.id, 'verifica_email') });
    const conteggio = accodate.length;
    const res = await post('/auth/email/reinvia', {}, u.cookie);
    expect(res.statusCode).toBe(409);
    expect(res.json<{ errore: { codice: string } }>().errore.codice).toBe('EMAIL_GIA_VERIFICATA');
    expect(accodate.length).toBe(conteggio);
  });

  it('senza sessione ⇒ 401', async () => {
    expect((await post('/auth/email/reinvia', {})).statusCode).toBe(401);
  });
});

describe('recupero password', () => {
  it('reimposta la password con il link, una sola volta, e chiude le sessioni', async () => {
    const u = await registrato();
    const res = await post('/auth/password/recupero', { email: u.email.toUpperCase() });
    expect(res.statusCode).toBe(204);
    const token = tokenDi(u.id, 'reset_password');

    expect((await post('/auth/password/reimposta', { token, password: NUOVA })).statusCode).toBe(
      204,
    );

    // Vecchia password rifiutata, nuova accettata, vecchia sessione chiusa.
    expect((await post('/auth/login', { email: u.email, password: PASSWORD })).statusCode).toBe(
      401,
    );
    expect((await post('/auth/login', { email: u.email, password: NUOVA })).statusCode).toBe(200);
    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: u.cookie },
    });
    expect(me.statusCode).toBe(401);

    // Link monouso.
    const ancora = await post('/auth/password/reimposta', { token, password: 'altra-password-3x' });
    expect(ancora.statusCode).toBe(400);

    const [evento] = await admin<{ azione: string }[]>`
      select azione from audit_accessi where utente_id = ${u.id} and azione = 'reset_password'`;
    expect(evento?.azione).toBe('reset_password');
  });

  it('link scaduto ⇒ 400', async () => {
    const u = await registrato();
    await post('/auth/password/recupero', { email: u.email });
    const token = tokenDi(u.id, 'reset_password');
    await admin`update verifica_auth set scade_il = now() - interval '1 minute'
      where identificatore = ${`reset-password:${token}`}`;
    const res = await post('/auth/password/reimposta', { token, password: NUOVA });
    expect(res.statusCode).toBe(400);
    expect((await post('/auth/login', { email: u.email, password: PASSWORD })).statusCode).toBe(
      200,
    );
  });

  it('email sconosciuta ⇒ stessa risposta e nessuna email', async () => {
    const prima = accodate.length;
    const res = await post('/auth/password/recupero', { email: 'nessuno@esempio.test' });
    expect(res.statusCode).toBe(204);
    expect(accodate.length).toBe(prima);
  });

  it('la nuova password rispetta le regole', async () => {
    const u = await registrato();
    await post('/auth/password/recupero', { email: u.email });
    const token = tokenDi(u.id, 'reset_password');
    const res = await post('/auth/password/reimposta', { token, password: 'corta' });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ errore: { codice: string } }>().errore.codice).toBe('VALIDAZIONE');
  });

  it('F-402: la nuova password non è la vecchia né contiene l’email; il link resta valido', async () => {
    const u = await registrato();
    await post('/auth/password/recupero', { email: u.email });
    const token = tokenDi(u.id, 'reset_password');
    const rifiutata = async (password: string, messaggio: RegExp) => {
      const res = await post('/auth/password/reimposta', { token, password });
      expect(res.statusCode).toBe(400);
      const { errore } = res.json<{
        errore: { codice: string; dettagli: Record<string, string[]> };
      }>();
      expect(errore.codice).toBe('VALIDAZIONE');
      expect(errore.dettagli['password']?.[0]).toMatch(messaggio);
    };
    await rifiutata(PASSWORD, /diversa da quella di prima/);
    await rifiutata(u.email.toUpperCase(), /indirizzo email/);
    await rifiutata(' '.repeat(14), /solo di spazi/);
    // Le password rifiutate non consumano il link.
    expect((await post('/auth/password/reimposta', { token, password: NUOVA })).statusCode).toBe(
      204,
    );
  });

  it('F-402: dal profilo la nuova password non contiene l’email', async () => {
    const u = await registrato();
    const res = await post(
      '/auth/password/cambia',
      { attuale: PASSWORD, nuova: `${u.email}-x` },
      u.cookie,
    );
    expect(res.statusCode).toBe(400);
    expect(res.json<{ errore: { dettagli: Record<string, string[]> } }>().errore.dettagli).toEqual({
      nuova: ['La password non può contenere il tuo indirizzo email'],
    });
  });

  it('le mutazioni richiedono l’header anti-CSRF', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/password/recupero',
      payload: { email: 'x@esempio.test' },
    });
    expect(res.statusCode).toBe(403);
  });
});
