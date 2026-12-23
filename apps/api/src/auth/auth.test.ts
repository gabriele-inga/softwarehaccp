/** Integrazione su PostgreSQL reale: registrazione, login, logout, sessioni e `/me` (F-003). */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cookieDi,
  creaAppTest,
  CSRF,
  registraConfermato,
  tokenEmail,
} from '../../test/app-test.js';

const appTest = creaAppTest();
const { app, admin, chiudi, email: accodate } = appTest;
afterAll(chiudi);

const PASSWORD = 'una-password-lunga-1';

interface RispostaUtente {
  utente: {
    id: string;
    email: string;
    nome: string;
    cognome: string | null;
    emailVerificata: boolean;
  };
}
interface RispostaMe extends RispostaUtente {
  membership: {
    id: string;
    tenantId: string;
    ruolo: string;
    tutteLeSedi: boolean;
    validoAl: string | null;
  }[];
}

let progressivo = 0;
function nuovaEmail(): string {
  progressivo += 1;
  return `utente${String(progressivo)}-${randomUUID().slice(0, 8)}@esempio.test`;
}

function registra(payload: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: '/api/v1/auth/registrazione', headers: CSRF, payload });
}

function login(email: string, password: string) {
  return app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: CSRF,
    payload: { email, password },
  });
}

function me(cookie?: string) {
  return app.inject({ method: 'GET', url: '/api/v1/me', headers: cookie ? { cookie } : {} });
}

/** Registrato e confermato: la prima sessione l'ha aperta il link di conferma (F-406). */
function utenteRegistrato(): Promise<{ id: string; email: string; cookie: string }> {
  return registraConfermato(appTest, {
    email: nuovaEmail(),
    password: PASSWORD,
    nome: 'Mario',
    cognome: 'Rossi',
  });
}

describe('registrazione', () => {
  it('F-406: crea l’utente senza sessione; il link di conferma apre la sessione con cookie HttpOnly, Secure, SameSite=Lax', async () => {
    const email = nuovaEmail();
    const res = await registra({
      email: email.toUpperCase(),
      password: PASSWORD,
      nome: 'Anna',
      cognome: 'Bianchi',
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({ esito: 'email_inviata' });
    expect(res.headers['set-cookie']).toBeUndefined();
    const [riga] = await admin<
      { id: string; nome: string; cognome: string; email_verificata: boolean }[]
    >`select id, nome, cognome, email_verificata from utente where email = ${email}`;
    expect(riga).toMatchObject({ nome: 'Anna', cognome: 'Bianchi', email_verificata: false });
    const [sessioni] = await admin<{ n: number }[]>`
      select count(*)::int as n from sessione where utente_id = ${riga?.id ?? ''}`;
    expect(sessioni?.n).toBe(0);

    const conferma = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/email/verifica',
      headers: CSRF,
      payload: { token: tokenEmail(accodate, riga?.id ?? '', 'verifica_email') },
    });
    expect(conferma.json()).toEqual({ giaConfermata: false, accesso: true });
    expect((await me(cookieDi(conferma))).json<RispostaUtente>().utente).toMatchObject({
      email,
      emailVerificata: true,
    });
    const setCookie = [conferma.headers['set-cookie']].flat().join('\n');
    expect(setCookie).toMatch(/__Secure-haccp\.session_token=/);
    const sessione = setCookie.split('\n').find((c) => c.includes('session_token=')) ?? '';
    expect(sessione).toMatch(/HttpOnly/i);
    expect(sessione).toMatch(/Secure/i);
    expect(sessione).toMatch(/SameSite=Lax/i);
  });

  it('salva la password come hash argon2id, mai in chiaro', async () => {
    const { id } = await utenteRegistrato();
    const righe = await admin<{ provider: string; password_hash: string }[]>`
      select provider, password_hash from account_auth where utente_id = ${id}`;
    expect(righe).toHaveLength(1);
    expect(righe[0]?.provider).toBe('credential');
    expect(righe[0]?.password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(righe[0]?.password_hash).not.toContain(PASSWORD);
  });

  it('password sotto i 12 caratteri → 400 VALIDAZIONE', async () => {
    const res = await registra({ email: nuovaEmail(), password: 'corta-11car', nome: 'Luca' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      errore: { codice: 'VALIDAZIONE', dettagli: { password: [expect.stringContaining('12')] } },
    });
  });

  it('email non valida o nome mancante → 400', async () => {
    const res = await registra({ email: 'non-una-email', password: PASSWORD });
    expect(res.statusCode).toBe(400);
    const dettagli = res.json<{ errore: { dettagli: Record<string, unknown> } }>().errore.dettagli;
    expect(Object.keys(dettagli).sort()).toEqual(['email', 'nome']);
  });

  it('F-402, F-406: email già registrata (anche maiuscola) → stessa risposta di un’email nuova, nessuna sessione, avviso al titolare', async () => {
    const { id, email } = await utenteRegistrato();
    const nuova = await registra({ email: nuovaEmail(), password: PASSWORD, nome: 'Altro' });
    const avvisi = () =>
      accodate.filter(
        (j) =>
          j.modello === 'account_esistente' &&
          j.destinatario.tipo === 'utente' &&
          j.destinatario.utenteId === id,
      ).length;
    const res = await registra({ email: email.toUpperCase(), password: PASSWORD, nome: 'Altro' });
    expect(res.statusCode).toBe(nuova.statusCode);
    expect(res.json()).toEqual(nuova.json());
    expect(res.json()).toEqual({ esito: 'email_inviata' });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(nuova.headers['set-cookie']).toBeUndefined();
    expect(avvisi()).toBe(1);
    // Nessun link di conferma al titolare: l'account c'è già.
    expect(
      accodate.filter(
        (j) =>
          j.modello === 'verifica_email' &&
          j.destinatario.tipo === 'utente' &&
          j.destinatario.utenteId === id,
      ),
    ).toHaveLength(1);
    // Di nuovo entro un'ora: stessa risposta, nessun secondo avviso.
    const ancora = await registra({ email, password: 'altra-password-lunga-9', nome: 'Altro' });
    expect(ancora.json()).toEqual({ esito: 'email_inviata' });
    expect(avvisi()).toBe(1);
    // L'account esistente non cambia: la password resta quella di prima.
    expect((await login(email, PASSWORD)).statusCode).toBe(200);
  });
});

describe('login', () => {
  let email: string;
  beforeAll(async () => {
    ({ email } = await utenteRegistrato());
  });

  it('credenziali corrette → 200 e nuova sessione valida per /me', async () => {
    const res = await login(email, PASSWORD);
    expect(res.statusCode).toBe(200);
    expect(res.json<RispostaUtente>().utente.email).toBe(email);
    const risposta = await me(cookieDi(res));
    expect(risposta.statusCode).toBe(200);
    expect(risposta.json<RispostaMe>().utente.email).toBe(email);
  });

  it('ogni login crea una sessione diversa (rotazione)', async () => {
    const primo = cookieDi(await login(email, PASSWORD));
    const secondo = cookieDi(await login(email, PASSWORD));
    expect(primo).not.toBe(secondo);
  });

  it("l'email non distingue maiuscole e minuscole", async () => {
    const res = await login(email.toUpperCase(), PASSWORD);
    expect(res.statusCode).toBe(200);
  });

  it('password errata ed email inesistente → 401 con lo stesso messaggio generico, senza cookie', async () => {
    const errata = await login(email, 'password-sbagliata-123');
    const inesistente = await login(nuovaEmail(), PASSWORD);
    const malformata = await login('non-una-email', '');

    for (const res of [errata, inesistente, malformata]) {
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({
        errore: { codice: 'CREDENZIALI_NON_VALIDE', messaggio: 'Email o password non corretti' },
      });
      expect(cookieDi(res)).toBe('');
    }
  });

  it('utente disattivato → 401 generico e nessuna sessione creata', async () => {
    const utente = await utenteRegistrato();
    await admin`update utente set stato = 'disattivato' where id = ${utente.id}`;
    await admin`delete from sessione where utente_id = ${utente.id}`;

    const res = await login(utente.email, PASSWORD);
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ errore: { codice: 'CREDENZIALI_NON_VALIDE' } });
    const [conteggio] = await admin<{ n: number }[]>`
      select count(*)::int as n from sessione where utente_id = ${utente.id}`;
    expect(conteggio?.n).toBe(0);
  });
});

describe('sessione e logout', () => {
  it('/me senza cookie o con cookie contraffatto → 401', async () => {
    const senza = await me();
    expect(senza.statusCode).toBe(401);
    expect(senza.json()).toMatchObject({ errore: { codice: 'NON_AUTENTICATO' } });

    const falso = await me('__Secure-haccp.session_token=inventato.firma');
    expect(falso.statusCode).toBe(401);
  });

  it('il token nel DB senza la firma del cookie non basta', async () => {
    const { id } = await utenteRegistrato();
    const [riga] = await admin<
      { token: string }[]
    >`select token from sessione where utente_id = ${id}`;
    const res = await me(`__Secure-haccp.session_token=${riga?.token ?? ''}`);
    expect(res.statusCode).toBe(401);
  });

  it('logout → 204, sessione eliminata e cookie precedente non più valido', async () => {
    const { id, cookie } = await utenteRegistrato();
    expect((await me(cookie)).statusCode).toBe(200);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { ...CSRF, cookie },
    });
    expect(res.statusCode).toBe(204);
    expect([res.headers['set-cookie']].flat().join('\n')).toMatch(/session_token=;.*Max-Age=0/i);

    expect((await me(cookie)).statusCode).toBe(401);
    const [conteggio] = await admin<{ n: number }[]>`
      select count(*)::int as n from sessione where utente_id = ${id}`;
    expect(conteggio?.n).toBe(0);
  });

  it('logout senza sessione è idempotente → 204', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: CSRF });
    expect(res.statusCode).toBe(204);
  });

  it('sessione revocata lato server (riga eliminata) → 401', async () => {
    const { id, cookie } = await utenteRegistrato();
    await admin`delete from sessione where utente_id = ${id}`;
    expect((await me(cookie)).statusCode).toBe(401);
  });

  it('sessione scaduta → 401', async () => {
    const { id, cookie } = await utenteRegistrato();
    await admin`update sessione set scade_il = now() - interval '1 minute' where utente_id = ${id}`;
    expect((await me(cookie)).statusCode).toBe(401);
  });

  it('revocare una sessione non tocca le altre sessioni dello stesso utente', async () => {
    const { email, cookie: primo } = await utenteRegistrato();
    const secondo = cookieDi(await login(email, PASSWORD));
    await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { ...CSRF, cookie: primo },
    });
    expect((await me(primo)).statusCode).toBe(401);
    expect((await me(secondo)).statusCode).toBe(200);
  });
});

describe('/me e membership', () => {
  it("restituisce solo le membership attive e valide dell'utente", async () => {
    const utente = await utenteRegistrato();
    const altro = await utenteRegistrato();
    const tenant = Array.from({ length: 7 }, () => randomUUID());
    await admin`insert into tenant ${admin(tenant.map((id, i) => ({ id, ragione_sociale: `Azienda ${String(i)}` })))}`;

    const ATTIVA = randomUUID();
    const ATTIVA_CON_SCADENZA = randomUUID();
    await admin`insert into membership
      (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, valido_al) values
      (${ATTIVA}, ${utente.id}, ${tenant[0] ?? ''}, 'admin', 'attivo', true, now() - interval '1 day', null),
      (${ATTIVA_CON_SCADENZA}, ${utente.id}, ${tenant[1] ?? ''}, 'auditor', 'attivo', false,
        now() - interval '1 day', now() + interval '30 days'),
      (${randomUUID()}, ${utente.id}, ${tenant[2] ?? ''}, 'dipendente', 'revocato', false, now() - interval '1 day', null),
      (${randomUUID()}, ${utente.id}, ${tenant[3] ?? ''}, 'dipendente', 'sospeso', false, now() - interval '1 day', null),
      (${randomUUID()}, ${utente.id}, ${tenant[4] ?? ''}, 'dipendente', 'invitato', false, now() - interval '1 day', null),
      (${randomUUID()}, ${utente.id}, ${tenant[5] ?? ''}, 'auditor', 'attivo', false,
        now() - interval '10 days', now() - interval '1 day'),
      (${randomUUID()}, ${utente.id}, ${tenant[6] ?? ''}, 'consulente', 'attivo', true, now() + interval '1 day', null),
      (${randomUUID()}, ${altro.id}, ${tenant[0] ?? ''}, 'dipendente', 'attivo', false, now() - interval '1 day', null)`;

    const res = await me(utente.cookie);
    expect(res.statusCode).toBe(200);
    const corpo = res.json<RispostaMe>();
    expect(corpo.utente).toEqual({
      id: utente.id,
      email: utente.email,
      nome: 'Mario',
      cognome: 'Rossi',
      emailVerificata: true,
    });
    expect(corpo.membership.map((m) => m.id).sort()).toEqual([ATTIVA, ATTIVA_CON_SCADENZA].sort());
    expect(corpo.membership.find((m) => m.id === ATTIVA)).toEqual({
      id: ATTIVA,
      tenantId: tenant[0],
      // F-119: dati dell'azienda per il selettore.
      ragioneSociale: 'Azienda 0',
      statoTenant: 'prova',
      ruolo: 'admin',
      tutteLeSedi: true,
      validoAl: null,
    });

    // L'altro utente vede solo la propria membership nello stesso tenant.
    const perAltro = (await me(altro.cookie)).json<RispostaMe>();
    expect(perAltro.membership.map((m) => m.tenantId)).toEqual([tenant[0]]);
    expect(perAltro.membership[0]?.ruolo).toBe('dipendente');
  });

  it('senza membership → elenco vuoto', async () => {
    const { cookie } = await utenteRegistrato();
    expect((await me(cookie)).json<RispostaMe>().membership).toEqual([]);
  });
});
