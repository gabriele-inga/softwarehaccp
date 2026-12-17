/** Dispositivo condiviso e PIN (F-022): abbinamento, blocco, sola sede, inattività, revoca, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { app, admin } = appTest;

const tablet = (metodo: 'GET' | 'POST', url: string, cookie: string, payload?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: { cookie, ...(metodo === 'POST' ? CSRF : {}) },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });

describe('dispositivo condiviso', () => {
  it('abbinamento, "Chi sei?", PIN con blocco, sessione solo della sede, inattività, revoca', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1, s2], 'Ahmed');
    const altroSede2 = await membro('dipendente', [s2], 'Sara');
    const idMembership = async (u: Utente) =>
      (
        await admin<{ id: string }[]>`
          select id from membership where utente_id = ${u.id} and tenant_id = ${tenantId}`
      )[0]?.id ?? '';

    // PIN: per chi non ha la 2FA obbligatoria; mai per l'Amministratore.
    expect(
      (
        await chiama('PUT', `${t}/membri/${await idMembership(dipendente)}/pin`, amministratore, {
          pin: '1234',
        })
      ).statusCode,
    ).toBe(204);
    await chiama('PUT', `${t}/membri/${await idMembership(altroSede2)}/pin`, amministratore, {
      pin: '9876',
    });
    expect(
      codiceErrore(
        await chiama(
          'PUT',
          `${t}/membri/${await idMembership(amministratore)}/pin`,
          amministratore,
          {
            pin: '1234',
          },
        ),
      ),
    ).toBe('PIN_NON_AMMESSO');
    const [pin] = await admin<{ pin_hash: string }[]>`
      select pin_hash from membership where utente_id = ${dipendente.id}`;
    expect(pin?.pin_hash).toMatch(/^\$argon2id\$/);

    // Abbinamento con il codice monouso.
    const creato = await chiama('POST', `${t}/sedi/${s1}/dispositivi`, amministratore, {
      nome: 'Tablet cucina',
    });
    expect(creato.statusCode).toBe(201);
    const { codice, dispositivo } = creato.json<{ codice: string; dispositivo: { id: string } }>();
    expect(codice).toMatch(/^[A-Z0-9]{8}$/);
    expect(
      codiceErrore(await tablet('POST', '/dispositivi/abbina', '', { codice: 'AAAAAAAA' })),
    ).toBe('CODICE_NON_VALIDO');
    const abbinato = await tablet('POST', '/dispositivi/abbina', '', { codice });
    expect(abbinato.json()).toMatchObject({ sede: 'S1', nome: 'Tablet cucina' });
    const cookieTablet = cookieDi(abbinato);
    expect(cookieTablet).toMatch(/haccp\.dispositivo=/);
    expect((await tablet('POST', '/dispositivi/abbina', '', { codice })).statusCode).toBe(422);

    // "Chi sei?": solo gli operatori della sede con un PIN.
    const chi = await tablet('GET', '/dispositivi/utenti', cookieTablet);
    expect(chi.json<{ operatori: { nome: string }[] }>().operatori.map((o) => o.nome)).toEqual([
      'Ahmed',
    ]);
    expect((await tablet('GET', '/dispositivi/utenti', '')).statusCode).toBe(401);

    // PIN errato: dopo il massimo dei tentativi (ESEMPIO 5) il PIN si blocca.
    const accedi = (pinProva: string, u = dipendente) =>
      tablet('POST', '/dispositivi/login-pin', cookieTablet, { utenteId: u.id, pin: pinProva });
    for (let i = 0; i < 4; i++) expect(codiceErrore(await accedi('0000'))).toBe('PIN_NON_VALIDO');
    expect(codiceErrore(await accedi('0000'))).toBe('PIN_BLOCCATO');
    expect(codiceErrore(await accedi('1234'))).toBe('PIN_BLOCCATO');
    expect(codiceErrore(await accedi('9876', altroSede2))).toBe('PIN_NON_VALIDO');
    await admin`update membership set pin_bloccato_fino = null, pin_tentativi = 0 where utente_id = ${dipendente.id}`;
    const ok = await accedi('1234');
    expect(ok.json()).toEqual({ tenantId, nome: 'Ahmed' });
    const sessione: Utente = { id: dipendente.id, cookie: cookieDi(ok) };

    // La sessione PIN vede solo la sede del dispositivo.
    const sedi = (await chiama('GET', `${t}/sedi`, sessione)).json<{ sedi: { id: string }[] }>();
    expect(sedi.sedi.map((s) => s.id)).toEqual([s1]);
    expect((await chiama('GET', `${t}/sedi/${s2}/oggi`, sessione)).statusCode).toBe(404);
    expect((await chiama('GET', `${t}/sedi/${s1}/oggi`, sessione)).statusCode).toBe(200);

    // F-264: dal tablet non si cambiano nome e password dell'account.
    const password = { attuale: 'una-password-lunga-1', nuova: 'una-nuova-password-2' };
    for (const r of [
      await chiama('PATCH', '/me', sessione, { nome: 'Altro', cognome: '' }),
      await chiama('POST', '/auth/password/cambia', sessione, password),
    ]) {
      expect(r.statusCode).toBe(403);
      expect(codiceErrore(r)).toBe('DISPOSITIVO_CONDIVISO');
    }

    // Inattività oltre il timeout del dispositivo: sessione chiusa.
    await admin`update sessione set ultima_attivita_il = now() - interval '1 hour'
      where dispositivo_id = ${dispositivo.id}`;
    expect(codiceErrore(await chiama('GET', `${t}/sedi`, sessione))).toBe('SESSIONE_SCADUTA');
    expect((await chiama('GET', `${t}/sedi`, sessione)).statusCode).toBe(401);

    // Revoca: sessioni chiuse e tablet non più abbinato.
    const di_nuovo: Utente = { id: dipendente.id, cookie: cookieDi(await accedi('1234')) };
    expect((await chiama('GET', `${t}/sedi`, di_nuovo)).statusCode).toBe(200);
    const altra = await azienda();
    expect(
      (
        await chiama(
          'POST',
          `${altra.t}/dispositivi/${dispositivo.id}/revoca`,
          altra.amministratore,
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (await chiama('POST', `${t}/dispositivi/${dispositivo.id}/revoca`, amministratore)).json(),
    ).toMatchObject({ stato: 'revocato' });
    expect((await chiama('GET', `${t}/sedi`, di_nuovo)).statusCode).toBe(401);
    expect((await tablet('GET', '/dispositivi/utenti', cookieTablet)).statusCode).toBe(401);

    // Audit: login PIN e fallimenti con l'utente; creazione e revoca del dispositivo.
    const accessi = await admin<{ azione: string; n: number }[]>`
      select azione, count(*)::int as n from audit_accessi where utente_id = ${dipendente.id}
        and azione like 'login_pin%' group by azione order by azione`;
    expect(accessi).toEqual([
      { azione: 'login_pin', n: 2 },
      { azione: 'login_pin_fallito', n: 5 },
    ]);
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'dispositivo' and entita_id = ${dispositivo.id}
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'revoca']);
  });
});
