/** Eventi di accesso nell'audit (F-121): registrazione, login riuscito/fallito, logout. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../test/app-test.js';

const { app, admin, chiudi } = creaAppTest();
afterAll(chiudi);

const PASSWORD = 'una-password-lunga-1';
const UA = 'Mozilla/5.0 (Test F-121)';

interface RigaAccesso {
  azione: string;
  utente_id: string | null;
  email: string | null;
  ip: string | null;
  user_agent: string | null;
  request_id: string | null;
}

function nuovaEmail(): string {
  return `accessi-${randomUUID().slice(0, 8)}@esempio.test`;
}

function post(
  url: string,
  payload?: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  return app.inject({
    method: 'POST',
    url: `/api/v1${url}`,
    headers: { ...CSRF, 'user-agent': UA, ...headers },
    ...(payload === undefined ? {} : { payload }),
  });
}

/** Registrato con l'api e indirizzo confermato nel DB (F-406), senza ancora nessun accesso. */
async function registrato(): Promise<{ id: string; email: string }> {
  const email = nuovaEmail();
  const res = await post('/auth/registrazione', { email, password: PASSWORD, nome: 'Rita' });
  expect(res.statusCode).toBe(201);
  const [riga] = await admin<{ id: string }[]>`
    update utente set email_verificata = true where email = ${email} returning id`;
  return { id: riga?.id ?? '', email };
}

function eventiUtente(utenteId: string) {
  return admin<RigaAccesso[]>`
    select azione, utente_id, email, ip, user_agent, request_id
    from audit_accessi where utente_id = ${utenteId} order by progressivo`;
}

function tentativiFalliti(email: string) {
  return admin<RigaAccesso[]>`
    select azione, utente_id, email, ip, user_agent, request_id
    from audit_accessi where azione = 'login_fallito' and email = ${email} order by progressivo`;
}

async function sessioni(utenteId: string): Promise<number> {
  const [r] = await admin<{ n: number }[]>`
    select count(*)::int as n from sessione where utente_id = ${utenteId}`;
  return r?.n ?? -1;
}

describe('audit degli accessi', () => {
  it('la registrazione scrive un evento con utente e metadati, senza email né password', async () => {
    const { id } = await registrato();
    const eventi = await eventiUtente(id);
    expect(eventi).toHaveLength(1);
    expect(eventi[0]).toMatchObject({
      azione: 'registrazione',
      utente_id: id,
      email: null,
      user_agent: UA,
    });
    expect(eventi[0]?.ip).toBeTruthy();
    expect(eventi[0]?.request_id).toBeTruthy();
  });

  it('login riuscito e logout scrivono un evento ciascuno; il logout senza sessione no', async () => {
    const { id, email } = await registrato();
    const res = await post('/auth/login', { email, password: PASSWORD });
    expect(res.statusCode).toBe(200);
    const logout = await post('/auth/logout', undefined, { cookie: cookieDi(res) });
    expect(logout.statusCode).toBe(204);
    expect((await post('/auth/logout')).statusCode).toBe(204);

    expect((await eventiUtente(id)).map((e) => [e.azione, e.email])).toEqual([
      ['registrazione', null],
      ['login', null],
      ['logout', null],
    ]);
  });

  it('un login fallito lascia una riga di audit e nessuna sessione', async () => {
    const { id, email } = await registrato();
    await admin`delete from sessione where utente_id = ${id}`;

    const res = await post('/auth/login', { email, password: 'password-sbagliata-123' });
    expect(res.statusCode).toBe(401);
    expect(cookieDi(res)).toBe('');

    expect(await sessioni(id)).toBe(0);
    const falliti = await tentativiFalliti(email);
    expect(falliti).toHaveLength(1);
    expect(falliti[0]).toMatchObject({ utente_id: null, user_agent: UA });
    // Nessuna traccia delle password (tentata o reale) in tutta la tabella.
    const [trovate] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_accessi a
      where a::text like '%password-sbagliata%' or a::text like ${`%${PASSWORD}%`}`;
    expect(trovate?.n).toBe(0);
  });

  it('registra come falliti anche email inesistente, input malformato e utente disattivato', async () => {
    const inesistente = nuovaEmail();
    const r1 = await post('/auth/login', { email: inesistente, password: PASSWORD });
    expect(r1.statusCode).toBe(401);
    expect(await tentativiFalliti(inesistente)).toHaveLength(1);

    const malformata = `non-una-email-${randomUUID().slice(0, 8)}`;
    expect((await post('/auth/login', { email: malformata, password: '' })).statusCode).toBe(401);
    expect(await tentativiFalliti(malformata)).toHaveLength(1);

    const disattivato = await registrato();
    await admin`update utente set stato = 'disattivato' where id = ${disattivato.id}`;
    await admin`delete from sessione where utente_id = ${disattivato.id}`;
    const res = await post('/auth/login', { email: disattivato.email, password: PASSWORD });
    expect(res.statusCode).toBe(401);
    expect(await sessioni(disattivato.id)).toBe(0);
    expect(await tentativiFalliti(disattivato.email)).toHaveLength(1);
    expect((await eventiUtente(disattivato.id)).map((e) => e.azione)).toEqual(['registrazione']);
  });

  it("se l'audit non si può scrivere il login fallisce e la sessione viene eliminata", async () => {
    const { id, email } = await registrato();
    await admin`delete from sessione where utente_id = ${id}`;
    // Guasto simulato solo per le richieste con questo user agent (gli altri test non lo usano).
    await admin`
      create or replace function test_audit_guasto() returns trigger language plpgsql as $$
      begin
        if new.user_agent = 'guasto-audit' then raise exception 'audit non disponibile'; end if;
        return new;
      end $$`;
    await admin`create trigger test_audit_guasto before insert on audit_accessi
      for each row execute function test_audit_guasto()`;
    try {
      const res = await post(
        '/auth/login',
        { email, password: PASSWORD },
        { 'user-agent': 'guasto-audit' },
      );
      expect(res.statusCode).toBe(500);
      expect(cookieDi(res)).toBe('');
      expect(await sessioni(id)).toBe(0);
    } finally {
      await admin`drop trigger test_audit_guasto on audit_accessi`;
      await admin`drop function test_audit_guasto()`;
    }
  });
});
