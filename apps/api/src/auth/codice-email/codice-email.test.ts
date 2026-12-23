/**
 * Verifica in due passaggi con codice via email (F-236) su PostgreSQL reale: obbligo per ruolo
 * scelto dall'Amministratore, login in due fasi, codice errato/scaduto/riusato/di un'altra sfida,
 * limiti di tentativi e di invii, blocco dell'account e sblocco assistito, audit.
 */
import { randomUUID } from 'node:crypto';
import { CODICE_EMAIL } from '@haccp/shared';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { cookieDi, creaAppTest, CSRF, registraConfermato } from '../../../test/app-test.js';
import { codiceErrore, scenario } from '../../../test/scenario.js';
import { sbloccoAssistitoCodiceEmail } from './sblocco.js';

const appTest = creaAppTest();
const { app, admin, chiudi, email: emailInviate, dipendenze } = appTest;
afterAll(chiudi);
afterEach(() => {
  vi.useRealTimers();
});

const PASSWORD = 'una-password-lunga-1';

function post(url: string, payload: unknown, cookie?: string) {
  return app.inject({
    method: 'POST',
    url: `/api/v1${url}`,
    headers: { ...CSRF, ...(cookie ? { cookie } : {}) },
    payload: payload as Record<string, unknown>,
  });
}

const get = (url: string, cookie: string) =>
  app.inject({ method: 'GET', url: `/api/v1${url}`, headers: { cookie } });

/** Utente con una membership nel tenant; `ruoliVerifica` = impostazione dell'azienda. */
async function nuovoUtente(ruolo: string, ruoliVerifica: string[]) {
  const email = `ce-${randomUUID().slice(0, 8)}@esempio.test`;
  const { id } = await registraConfermato(appTest, { email, password: PASSWORD, nome: 'Anna' });
  const tenantId = await nuovoTenant(ruoliVerifica);
  await membro(id, tenantId, ruolo);
  return { id, email, tenantId };
}

async function nuovoTenant(ruoliVerifica: string[]) {
  const tenantId = randomUUID();
  await admin`insert into tenant (id, ragione_sociale, ruoli_verifica_email)
    values (${tenantId}, 'Trattoria', ${ruoliVerifica})`;
  return tenantId;
}

async function membro(utenteId: string, tenantId: string, ruolo: string) {
  await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
    values (${utenteId}, ${tenantId}, ${ruolo}, 'attivo', true)`;
}

async function eventi(utenteId: string, azione: string): Promise<number> {
  const [r] = await admin<{ n: number }[]>`
    select count(*)::int as n from audit_accessi where utente_id = ${utenteId} and azione = ${azione}`;
  return r?.n ?? 0;
}

async function sessioni(utenteId: string): Promise<number> {
  const [r] = await admin<{ n: number }[]>`
    select count(*)::int as n from sessione where utente_id = ${utenteId}`;
  return r?.n ?? 0;
}

/** Ultimo codice accodato per l'utente (l'email del worker). */
function ultimoCodice(utenteId: string): string {
  const job = emailInviate
    .filter(
      (e) =>
        e.modello === 'codice_accesso' &&
        e.destinatario.tipo === 'utente' &&
        e.destinatario.utenteId === utenteId,
    )
    .at(-1);
  const codice = job?.parametri?.['codice'];
  if (!codice) throw new Error('nessun codice inviato');
  return codice;
}

/** Codice sicuramente diverso da quello giusto. */
const sbagliato = (codice: string) => (codice === '000000' ? '111111' : '000000');

/** Login con password che chiede il codice: restituisce il cookie della sfida. */
async function primaFase(email: string): Promise<string> {
  const res = await post('/auth/login', { email, password: PASSWORD });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ esito: 'codice_richiesto' });
  const cookie = cookieDi(res);
  expect(cookie).toMatch(/^__Secure-haccp\.codice_email=[A-Za-z0-9_-]{43}$/);
  return cookie;
}

describe('obbligo per ruolo', () => {
  it('senza ruoli scelti dall’azienda basta la password (nessun codice inviato)', async () => {
    const u = await nuovoUtente('admin', []);
    const res = await post('/auth/login', { email: u.email, password: PASSWORD });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ esito: 'accesso', utente: { id: u.id } });
    expect(await eventi(u.id, 'codice_email_inviato')).toBe(0);
    expect((await get('/me', cookieDi(res))).statusCode).toBe(200);
  });

  it('un ruolo non scelto non richiede il codice', async () => {
    const u = await nuovoUtente('dipendente', ['admin', 'consulente']);
    const res = await post('/auth/login', { email: u.email, password: PASSWORD });
    expect(res.json()).toMatchObject({ esito: 'accesso' });
  });

  it('con più aziende vale la regola più severa', async () => {
    const u = await nuovoUtente('consulente', []);
    expect(
      (await post('/auth/login', { email: u.email, password: PASSWORD })).json(),
    ).toMatchObject({ esito: 'accesso' });
    await membro(u.id, await nuovoTenant(['consulente']), 'consulente');
    await primaFase(u.email);
  });
});

describe('login in due fasi', () => {
  it('password giusta: nessuna sessione finché il codice non è verificato', async () => {
    const u = await nuovoUtente('admin', ['admin']);
    const prima = await sessioni(u.id);
    const cookie = await primaFase(u.email);
    expect(await sessioni(u.id)).toBe(prima);
    expect(await eventi(u.id, 'codice_email_inviato')).toBe(1);

    const codice = ultimoCodice(u.id);
    expect(codice).toMatch(/^\d{6}$/);
    // Nel DB solo l'hash del codice e del token (mai i valori in chiaro).
    const righe = await admin<{ identificatore: string; valore: string }[]>`
      select identificatore, valore from verifica_auth where identificatore like 'codice-email:%'`;
    const token = cookie.split('=')[1] ?? '';
    for (const r of righe) {
      expect(r.valore).not.toContain(codice);
      expect(r.identificatore).not.toContain(token);
    }

    // Con il solo cookie della sfida (mezzo accesso) le altre rotte restano chiuse.
    expect((await get('/me', cookie)).statusCode).toBe(401);
    expect((await get(`/t/${u.tenantId}/contesto`, cookie)).statusCode).toBe(401);
    expect((await get('/consulente/clienti', cookie)).statusCode).toBe(401);
    expect((await get('/me/dati-personali', cookie)).statusCode).toBe(401);

    const ok = await post(
      '/auth/codice/verifica',
      { codice: ` ${codice.slice(0, 3)} ${codice.slice(3)} ` },
      cookie,
    );
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ esito: 'accesso', utente: { id: u.id, email: u.email } });
    const sessione = cookieDi(ok);
    expect(sessione).toContain('__Secure-haccp.session_token=');
    expect(ok.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringMatching(/^__Secure-haccp\.codice_email=; Max-Age=0/)]),
    );
    expect((await get(`/t/${u.tenantId}/contesto`, sessione)).statusCode).toBe(200);
    expect(await eventi(u.id, 'codice_email_verificato')).toBe(1);
    // Uno dal link di conferma (F-406, prima dell'ingresso nell'azienda), uno dopo il codice.
    expect(await eventi(u.id, 'login')).toBe(2);

    // Lo stesso codice non vale una seconda volta.
    const riuso = await post('/auth/codice/verifica', { codice }, cookie);
    expect(riuso.statusCode).toBe(401);
    expect(codiceErrore(riuso)).toBe('SFIDA_NON_VALIDA');
  });

  it('codice errato: 400 e audit; poi il giusto entra', async () => {
    const u = await nuovoUtente('admin', ['admin']);
    const cookie = await primaFase(u.email);
    const codice = ultimoCodice(u.id);
    const errato = await post('/auth/codice/verifica', { codice: sbagliato(codice) }, cookie);
    expect(errato.statusCode).toBe(400);
    expect(codiceErrore(errato)).toBe('CODICE_NON_VALIDO');
    expect(await eventi(u.id, 'codice_email_fallito')).toBe(1);
    const formato = await post('/auth/codice/verifica', { codice: '12ab56' }, cookie);
    expect(formato.statusCode).toBe(400);
    expect((await post('/auth/codice/verifica', { codice }, cookie)).statusCode).toBe(200);
  });

  it('senza cookie o con un cookie inventato: 401 SFIDA_NON_VALIDA', async () => {
    const senza = await post('/auth/codice/verifica', { codice: '123456' });
    expect(codiceErrore(senza)).toBe('SFIDA_NON_VALIDA');
    const inventato = await post(
      '/auth/codice/verifica',
      { codice: '123456' },
      `__Secure-haccp.codice_email=${'a'.repeat(43)}`,
    );
    expect(inventato.statusCode).toBe(401);
  });

  it('il codice della sfida di un altro utente non vale', async () => {
    const a = await nuovoUtente('admin', ['admin']);
    const b = await nuovoUtente('admin', ['admin']);
    await primaFase(a.email);
    const cookieB = await primaFase(b.email);
    const codiceA = ultimoCodice(a.id);
    if (codiceA === ultimoCodice(b.id)) return; // coincidenza 1 su un milione
    const res = await post('/auth/codice/verifica', { codice: codiceA }, cookieB);
    expect(res.statusCode).toBe(400);
    expect(codiceErrore(res)).toBe('CODICE_NON_VALIDO');
    expect(await sessioni(a.id)).toBe(1); // solo quella del link di conferma
  });

  it('codice scaduto: 400 CODICE_SCADUTO senza penalità; il nuovo codice entra', async () => {
    const u = await nuovoUtente('admin', ['admin']);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now());
    const cookie = await primaFase(u.email);
    const vecchio = ultimoCodice(u.id);
    vi.setSystemTime(Date.now() + (CODICE_EMAIL.validitaMinuti * 60 + 1) * 1000);
    const scaduto = await post('/auth/codice/verifica', { codice: vecchio }, cookie);
    expect(scaduto.statusCode).toBe(400);
    expect(codiceErrore(scaduto)).toBe('CODICE_SCADUTO');
    expect(await eventi(u.id, 'codice_email_fallito')).toBe(0);

    expect((await post('/auth/codice/reinvia', {}, cookie)).statusCode).toBe(204);
    const nuovo = ultimoCodice(u.id);
    expect(await eventi(u.id, 'codice_email_inviato')).toBe(2);
    if (nuovo !== vecchio) {
      // Il codice precedente non vale più (sostituito).
      const vecchioDiNuovo = await post('/auth/codice/verifica', { codice: vecchio }, cookie);
      expect(codiceErrore(vecchioDiNuovo)).toBe('CODICE_NON_VALIDO');
    }
    expect((await post('/auth/codice/verifica', { codice: nuovo }, cookie)).statusCode).toBe(200);
  });
});

describe('limiti', () => {
  it(`dopo ${String(CODICE_EMAIL.tentativiPerSfida)} codici errati si riparte dalla password`, async () => {
    const u = await nuovoUtente('admin', ['admin']);
    const cookie = await primaFase(u.email);
    const codice = ultimoCodice(u.id);
    for (let i = 1; i < CODICE_EMAIL.tentativiPerSfida; i++) {
      const r = await post('/auth/codice/verifica', { codice: sbagliato(codice) }, cookie);
      expect(codiceErrore(r)).toBe('CODICE_NON_VALIDO');
    }
    const ultimo = await post('/auth/codice/verifica', { codice: sbagliato(codice) }, cookie);
    expect(ultimo.statusCode).toBe(401);
    expect(codiceErrore(ultimo)).toBe('SFIDA_NON_VALIDA');
    // Anche il codice giusto ormai non apre la sessione.
    expect((await post('/auth/codice/verifica', { codice }, cookie)).statusCode).toBe(401);
    expect(await sessioni(u.id)).toBe(1);
  });

  it('reinvio: attesa minima e numero massimo di invii per sfida', async () => {
    const u = await nuovoUtente('admin', ['admin']);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now());
    const cookie = await primaFase(u.email);
    const subito = await post('/auth/codice/reinvia', {}, cookie);
    expect(subito.statusCode).toBe(429);
    expect(codiceErrore(subito)).toBe('TROPPE_RICHIESTE');
    expect(Number(subito.headers['retry-after'])).toBeGreaterThan(0);
    for (let i = 1; i < CODICE_EMAIL.inviiPerSfida; i++) {
      vi.setSystemTime(Date.now() + CODICE_EMAIL.attesaReinvioSecondi * 1000);
      expect((await post('/auth/codice/reinvia', {}, cookie)).statusCode).toBe(204);
    }
    vi.setSystemTime(Date.now() + CODICE_EMAIL.attesaReinvioSecondi * 1000);
    const troppi = await post('/auth/codice/reinvia', {}, cookie);
    expect(troppi.statusCode).toBe(401);
    expect(codiceErrore(troppi)).toBe('SFIDA_NON_VALIDA');
    expect(await eventi(u.id, 'codice_email_inviato')).toBe(CODICE_EMAIL.inviiPerSfida);
    expect((await post('/auth/codice/reinvia', {})).statusCode).toBe(401);
  });

  it('troppi codici errati sull’account: blocco, poi sblocco assistito', async () => {
    const u = await nuovoUtente('admin', ['admin']);
    let errati = 0;
    let ultimo;
    while (errati < CODICE_EMAIL.fallitiPerAccount) {
      const cookie = await primaFase(u.email);
      const codice = ultimoCodice(u.id);
      for (
        let i = 0;
        i < CODICE_EMAIL.tentativiPerSfida && errati < CODICE_EMAIL.fallitiPerAccount;
        i++
      ) {
        ultimo = await post('/auth/codice/verifica', { codice: sbagliato(codice) }, cookie);
        errati++;
      }
    }
    expect(ultimo?.statusCode).toBe(429);
    expect(ultimo && codiceErrore(ultimo)).toBe('ACCOUNT_BLOCCATO');
    expect(await eventi(u.id, 'codice_email_bloccato')).toBe(1);

    // Bloccato: anche con la password giusta nessun nuovo codice parte.
    const inviati = await eventi(u.id, 'codice_email_inviato');
    const login = await post('/auth/login', { email: u.email, password: PASSWORD });
    expect(login.statusCode).toBe(429);
    expect(codiceErrore(login)).toBe('ACCOUNT_BLOCCATO');
    expect(Number(login.headers['retry-after'])).toBeGreaterThan(0);
    expect(await eventi(u.id, 'codice_email_inviato')).toBe(inviati);

    expect(
      await sbloccoAssistitoCodiceEmail(dipendenze.db, {
        email: 'nessuno@esempio.test',
        operatore: 'Mario (supporto)',
      }),
    ).toBeNull();
    await expect(
      sbloccoAssistitoCodiceEmail(dipendenze.db, { email: u.email, operatore: ' ' }),
    ).rejects.toThrow(/operatore/);
    expect(
      await sbloccoAssistitoCodiceEmail(dipendenze.db, {
        email: u.email,
        operatore: 'Mario (supporto)',
      }),
    ).toMatchObject({ utenteId: u.id });
    const [riga] = await admin<{ operatore: string }[]>`
      select operatore from audit_accessi where utente_id = ${u.id} and azione = 'codice_email_sbloccato'`;
    expect(riga?.operatore).toBe('Mario (supporto)');

    const cookie = await primaFase(u.email);
    expect(
      (await post('/auth/codice/verifica', { codice: ultimoCodice(u.id) }, cookie)).statusCode,
    ).toBe(200);
  });
});

describe('impostazione dell’azienda', () => {
  const { chiama, azienda } = scenario(appTest);

  it('solo l’Amministratore sceglie i ruoli; la modifica va nell’audit del tenant', async () => {
    const { t, tenantId, amministratore, membro: nuovoMembro } = await azienda();
    expect((await chiama('GET', `${t}/azienda/verifica-accesso`, amministratore)).json()).toEqual({
      ruoli: [],
    });

    const responsabile = await nuovoMembro('responsabile_haccp', '*');
    const consulente = await nuovoMembro('consulente', '*');
    const dipendente = await nuovoMembro('dipendente', '*');
    for (const u of [responsabile, consulente, dipendente]) {
      const r = await chiama('PUT', `${t}/azienda/verifica-accesso`, u, { ruoli: [] });
      expect(r.statusCode).toBe(403);
    }
    expect((await chiama('GET', `${t}/azienda/verifica-accesso`, responsabile)).statusCode).toBe(
      200,
    );
    expect((await chiama('GET', `${t}/azienda/verifica-accesso`, dipendente)).statusCode).toBe(403);

    const nonValido = await chiama('PUT', `${t}/azienda/verifica-accesso`, amministratore, {
      ruoli: ['cuoco'],
    });
    expect(nonValido.statusCode).toBe(400);

    const ok = await chiama('PUT', `${t}/azienda/verifica-accesso`, amministratore, {
      ruoli: ['consulente', 'admin', 'admin'],
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ ruoli: ['admin', 'consulente'] });
    const [voce] = await admin<{ prima: unknown; dopo: unknown }[]>`
      select prima, dopo from audit_log where tenant_id = ${tenantId} and entita_tipo = 'azienda'
        and azione = 'modifica' order by il desc limit 1`;
    expect(voce).toMatchObject({
      prima: { ruoliVerificaEmail: [] },
      dopo: { ruoliVerificaEmail: ['admin', 'consulente'] },
    });

    // Vale dal login successivo: il consulente ora riceve il codice.
    const [c] = await admin<
      { email: string }[]
    >`select email from utente where id = ${consulente.id}`;
    const login = await post('/auth/login', { email: c?.email, password: 'una-password-lunga-1' });
    expect(login.json()).toEqual({ esito: 'codice_richiesto' });
  });
});
