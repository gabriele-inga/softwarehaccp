/** F-264: nome e password cambiati dal profilo, con la sessione aperta, su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { app, admin } = appTest;
const { chiama, azienda } = scenario(appTest);

const PASSWORD = 'una-password-lunga-1';
const NUOVA = 'una-nuova-password-2';

const post = (url: string, payload: object, cookie = '') =>
  app.inject({
    method: 'POST',
    url: `/api/v1${url}`,
    headers: { ...CSRF, ...(cookie ? { cookie } : {}) },
    payload: payload as Record<string, unknown>,
  });
const me = (cookie: string) =>
  app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } });

async function registrato() {
  const email = `prof-${randomUUID().slice(0, 8)}@esempio.test`;
  const r = await post('/auth/registrazione', { email, password: PASSWORD, nome: 'Anna' });
  expect(r.statusCode).toBe(201);
  return { id: r.json<{ utente: { id: string } }>().utente.id, email, cookie: cookieDi(r) };
}

describe('cambio della password dal profilo', () => {
  it('serve quella attuale; chiude le altre sessioni e tiene aperta questa', async () => {
    const u = await registrato();
    const altra = cookieDi(await post('/auth/login', { email: u.email, password: PASSWORD }));
    expect((await me(altra)).statusCode).toBe(200);

    const errata = await post(
      '/auth/password/cambia',
      { attuale: 'non-e-quella-giusta', nuova: NUOVA },
      u.cookie,
    );
    expect(errata.statusCode).toBe(403);
    expect(codiceErrore(errata)).toBe('PASSWORD_ATTUALE_ERRATA');
    expect((await me(altra)).statusCode).toBe(200);

    const ok = await post('/auth/password/cambia', { attuale: PASSWORD, nuova: NUOVA }, u.cookie);
    expect(ok.statusCode).toBe(204);
    expect((await me(cookieDi(ok))).statusCode).toBe(200);
    expect((await me(altra)).statusCode).toBe(401);
    expect((await me(u.cookie)).statusCode).toBe(401);

    const login = (password: string) => post('/auth/login', { email: u.email, password });
    expect((await login(PASSWORD)).statusCode).toBe(401);
    expect((await login(NUOVA)).statusCode).toBe(200);
    const [r] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_accessi
        where utente_id = ${u.id} and azione = 'reset_password'`;
    expect(r?.n).toBe(1);
  });

  it('rifiuta senza sessione, una password corta, comune o uguale a quella attuale', async () => {
    const u = await registrato();
    const cambia = (nuova: string, cookie = u.cookie) =>
      post('/auth/password/cambia', { attuale: PASSWORD, nuova }, cookie);
    expect((await cambia(NUOVA, '')).statusCode).toBe(401);
    for (const nuova of ['corta', PASSWORD]) {
      const r = await cambia(nuova);
      expect(r.statusCode).toBe(400);
      expect(r.json<{ errore: { dettagli: object } }>().errore.dettagli).toHaveProperty('nuova');
    }
    expect((await me(u.cookie)).statusCode).toBe(200);
  });
});

describe('cambio del nome', () => {
  it('vale in tutte le aziende e il cambio resta nel registro delle modifiche di ciascuna', async () => {
    const a = await azienda();
    const b = await azienda();
    const anna = a.amministratore;
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${anna.id}, ${b.tenantId}, 'dipendente', 'attivo', true)`;
    const voci = () => admin<{ tenant_id: string; prima: object; dopo: object }[]>`
      select tenant_id, prima, dopo from audit_log
        where entita_tipo = 'utente' and entita_id = ${anna.id} order by progressivo`;

    const r = await chiama('PATCH', '/me', anna, { nome: '  Anna Maria ', cognome: 'Verdi' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ utente: { nome: 'Anna Maria', cognome: 'Verdi' } });
    expect((await me(anna.cookie)).json()).toMatchObject({ utente: { nome: 'Anna Maria' } });

    const scritte = await voci();
    expect(new Set(scritte.map((v) => v.tenant_id))).toEqual(new Set([a.tenantId, b.tenantId]));
    for (const v of scritte) expect(v.dopo).toEqual({ nome: 'Anna Maria', cognome: 'Verdi' });

    // Lo stesso nome non scrive altro; il cognome vuoto si toglie.
    await chiama('PATCH', '/me', anna, { nome: 'Anna Maria', cognome: 'Verdi' });
    expect(await voci()).toHaveLength(2);
    const senza = await chiama('PATCH', '/me', anna, { nome: 'Anna Maria', cognome: ' ' });
    expect(senza.json()).toMatchObject({ utente: { cognome: null } });
  });

  it('nome obbligatorio; senza sessione 401; l’email non si cambia da qui', async () => {
    const u = await registrato();
    const cambia = (dati: object, cookie: string) =>
      app.inject({
        method: 'PATCH',
        url: '/api/v1/me',
        headers: { ...CSRF, cookie },
        payload: dati as Record<string, unknown>,
      });
    expect((await cambia({ nome: ' ', cognome: '' }, u.cookie)).statusCode).toBe(400);
    expect((await cambia({ nome: 'Anna', cognome: '' }, '')).statusCode).toBe(401);
    const r = await cambia({ nome: 'Anna', cognome: '', email: 'altra@esempio.test' }, u.cookie);
    expect(r.json()).toMatchObject({ utente: { email: u.email } });
  });
});

describe('giro guidato iniziale (F-277)', () => {
  const segna = (cookie: string) => post('/me/giro-iniziale', {}, cookie);
  const daFare = async (cookie: string) => (await me(cookie)).json<{ giroDaFare: boolean }>();

  it('da fare per chi è appena registrato; una volta segnato vale su ogni sessione', async () => {
    const u = await registrato();
    const altri = await registrato();
    expect(await daFare(u.cookie)).toMatchObject({ giroDaFare: true });

    expect((await segna(u.cookie)).statusCode).toBe(204);
    const quando = async () => {
      const [r] = await admin<{ il: Date }[]>`
        select giro_iniziale_il as il from utente where id = ${u.id}`;
      return r?.il.getTime();
    };
    const prima = await quando();
    expect(await daFare(u.cookie)).toMatchObject({ giroDaFare: false });
    const altrove = cookieDi(await post('/auth/login', { email: u.email, password: PASSWORD }));
    expect(await daFare(altrove)).toMatchObject({ giroDaFare: false });

    // Rifarlo non sposta la data, e gli altri utenti non cambiano.
    expect((await segna(altrove)).statusCode).toBe(204);
    expect(await quando()).toBe(prima);
    expect(await daFare(altri.cookie)).toMatchObject({ giroDaFare: true });
  });

  it('senza sessione 401', async () => {
    expect((await segna('')).statusCode).toBe(401);
  });
});
