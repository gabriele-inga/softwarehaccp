/** 2FA TOTP (F-011) su PostgreSQL reale: attivazione, login in due fasi, backup, disattivazione. */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../../test/app-test.js';
import { resetAssistitoDueFattori } from './reset.js';
import { codiceTotp, daBase32, PERIODO_SECONDI, passoCorrente } from './totp.js';

const appTest = creaAppTest();
const { app, admin, chiudi } = appTest;
afterAll(chiudi);

// Solo `Date` è finto: ogni test avanza di un intervallo TOTP quando serve un codice nuovo.
// Si parte dall'ora reale (allineata all'intervallo): le scadenze delle sfide si confrontano
// con `now()` del DB, un'ora fissa farebbe fallire i test a seconda dell'orario.
beforeEach(() => {
  const adesso = Date.now();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Math.floor(adesso / (PERIODO_SECONDI * 1000)) * PERIODO_SECONDI * 1000);
});
afterEach(() => {
  vi.useRealTimers();
});
const prossimoIntervallo = () => {
  vi.setSystemTime(Date.now() + PERIODO_SECONDI * 1000);
};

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

const codiceErrore = (res: { json: <T>() => T }) =>
  res.json<{ errore: { codice: string } }>().errore.codice;

async function nuovoUtente(ruolo?: 'admin' | 'consulente' | 'dipendente') {
  const email = `df-${randomUUID().slice(0, 8)}@esempio.test`;
  const res = await post('/auth/registrazione', { email, password: PASSWORD, nome: 'Anna' });
  expect(res.statusCode).toBe(201);
  const id = res.json<{ utente: { id: string } }>().utente.id;
  const tenantId = randomUUID();
  if (ruolo) {
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${id}, ${tenantId}, ${ruolo}, 'attivo', true)`;
  }
  return { id, email, tenantId, cookie: cookieDi(res) };
}

/** Attiva la 2FA: restituisce il segreto (per calcolare i codici) e i codici di backup. */
async function attiva(cookie: string) {
  const avvio = await post('/auth/2fa/attiva', {}, cookie);
  expect(avvio.statusCode).toBe(200);
  const { segreto } = avvio.json<{ segreto: string }>();
  const chiave = daBase32(segreto);
  const conferma = await post('/auth/2fa/conferma', { codice: codiceOra(chiave) }, cookie);
  expect(conferma.statusCode).toBe(200);
  return { chiave, codiciBackup: conferma.json<{ codiciBackup: string[] }>().codiciBackup };
}

const codiceOra = (chiave: Buffer) => codiceTotp(chiave, passoCorrente(Date.now()));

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

/** Login con password: restituisce la risposta e i cookie impostati. */
async function login(email: string) {
  const res = await post('/auth/login', { email, password: PASSWORD });
  expect(res.statusCode).toBe(200);
  return { res, cookie: cookieDi(res) };
}

describe('attivazione', () => {
  it('Admin senza 2FA: accesso solo per attivarla; poi le rotte aziendali si aprono', async () => {
    const u = await nuovoUtente('admin');
    const { res, cookie } = await login(u.email);
    expect(res.json()).toMatchObject({ esito: 'accesso', attivaDueFattori: true });

    const bloccata = await get(`/t/${u.tenantId}/contesto`, cookie);
    expect(bloccata.statusCode).toBe(403);
    expect(codiceErrore(bloccata)).toBe('DUE_FATTORI_DA_ATTIVARE');
    expect((await get('/me', cookie)).json()).toMatchObject({
      dueFattori: { richiesta: true, attiva: false },
    });

    const avvio = await post('/auth/2fa/attiva', {}, cookie);
    expect(avvio.statusCode).toBe(200);
    const corpo = avvio.json<{ segreto: string; uri: string; qrSvg: string }>();
    expect(corpo.uri).toMatch(/^otpauth:\/\/totp\//);
    expect(corpo.qrSvg).toMatch(/^<svg/);
    const chiave = daBase32(corpo.segreto);

    // Nel DB solo il segreto cifrato.
    const [riga] = await admin<{ segreto_cifrato: string }[]>`
      select segreto_cifrato from due_fattori where utente_id = ${u.id}`;
    expect(riga?.segreto_cifrato).toMatch(/^v1\./);
    expect(riga?.segreto_cifrato).not.toContain(corpo.segreto.replaceAll(' ', ''));

    const sbagliato = await post('/auth/2fa/conferma', { codice: '000000' }, cookie);
    expect(sbagliato.statusCode).toBe(400);
    expect(codiceErrore(sbagliato)).toBe('CODICE_NON_VALIDO');
    expect(await eventi(u.id, 'due_fattori_attivata')).toBe(0);

    const ok = await post('/auth/2fa/conferma', { codice: codiceOra(chiave) }, cookie);
    expect(ok.statusCode).toBe(200);
    const { codiciBackup } = ok.json<{ codiciBackup: string[] }>();
    expect(codiciBackup).toHaveLength(10);
    const [hash] = await admin<{ codici: string[] }[]>`
      select codici_backup_hash as codici from due_fattori where utente_id = ${u.id}`;
    expect(hash?.codici).toHaveLength(10);
    for (const c of codiciBackup) expect(JSON.stringify(hash)).not.toContain(c.replace('-', ''));
    expect(await eventi(u.id, 'due_fattori_attivata')).toBe(1);

    expect((await get(`/t/${u.tenantId}/contesto`, cookie)).statusCode).toBe(200);
    expect((await post('/auth/2fa/attiva', {}, cookie)).statusCode).toBe(409);
  });

  it('un Dipendente non è obbligato, ma può attivarla', async () => {
    const u = await nuovoUtente('dipendente');
    const { res } = await login(u.email);
    expect(res.json()).toMatchObject({ esito: 'accesso', attivaDueFattori: false });
    await attiva(u.cookie);
    prossimoIntervallo();
    expect((await login(u.email)).res.json()).toEqual({ esito: 'codice_richiesto' });
  });

  it('senza sessione ⇒ 401', async () => {
    expect((await post('/auth/2fa/attiva', {})).statusCode).toBe(401);
    expect((await post('/auth/2fa/conferma', { codice: '123456' })).statusCode).toBe(401);
  });
});

describe('login in due fasi', () => {
  it('senza codice valido nessuna sessione; con il codice sì, una volta sola', async () => {
    const u = await nuovoUtente('consulente');
    const { chiave } = await attiva(u.cookie);
    await admin`delete from sessione where utente_id = ${u.id}`;
    prossimoIntervallo();

    const { res, cookie: sfida } = await login(u.email);
    expect(res.json()).toEqual({ esito: 'codice_richiesto' });
    // Nessun cookie di sessione, nessuna sessione nel DB: la password da sola non basta.
    expect(sfida).not.toMatch(/session_token/);
    expect(sfida).toMatch(/due_fattori=/);
    expect(await sessioni(u.id)).toBe(0);
    expect((await get('/me', sfida)).statusCode).toBe(401);

    const errato = await post('/auth/2fa/verifica', { codice: '000000' }, sfida);
    expect(errato.statusCode).toBe(400);
    expect(await sessioni(u.id)).toBe(0);
    expect(await eventi(u.id, 'due_fattori_fallito')).toBe(1);

    const codice = codiceOra(chiave);
    const ok = await post('/auth/2fa/verifica', { codice }, sfida);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ esito: 'accesso', utente: { id: u.id } });
    const sessione = cookieDi(ok);
    expect(sessione).toMatch(/session_token/);
    expect((await get('/me', sessione)).statusCode).toBe(200);
    expect(await sessioni(u.id)).toBe(1);

    // La sfida è consumata; lo stesso codice non vale per un secondo login.
    expect((await post('/auth/2fa/verifica', { codice }, sfida)).statusCode).toBe(401);
    const altro = await login(u.email);
    expect((await post('/auth/2fa/verifica', { codice }, altro.cookie)).statusCode).toBe(400);
  });

  it('un codice di backup vale una sola volta', async () => {
    const u = await nuovoUtente('admin');
    const { codiciBackup } = await attiva(u.cookie);
    const codice = (codiciBackup[0] ?? '').toUpperCase();

    const primo = await login(u.email);
    expect((await post('/auth/2fa/verifica', { codice }, primo.cookie)).statusCode).toBe(200);
    const secondo = await login(u.email);
    expect((await post('/auth/2fa/verifica', { codice }, secondo.cookie)).statusCode).toBe(400);
  });

  it(`dopo troppi codici errati la sfida non vale più`, async () => {
    const u = await nuovoUtente('admin');
    const { chiave } = await attiva(u.cookie);
    prossimoIntervallo();
    const { cookie } = await login(u.email);
    for (let i = 0; i < 5; i++) {
      expect((await post('/auth/2fa/verifica', { codice: '000000' }, cookie)).statusCode).toBe(400);
    }
    const res = await post('/auth/2fa/verifica', { codice: codiceOra(chiave) }, cookie);
    expect(res.statusCode).toBe(401);
    expect(codiceErrore(res)).toBe('SFIDA_NON_VALIDA');
    expect(await sessioni(u.id)).toBe(1); // solo quella della registrazione
  });

  it('senza cookie di sfida ⇒ 401; codice malformato ⇒ 400', async () => {
    const res = await post('/auth/2fa/verifica', { codice: '123456' });
    expect(res.statusCode).toBe(401);
    expect(codiceErrore(res)).toBe('SFIDA_NON_VALIDA');
    expect((await post('/auth/2fa/verifica', { codice: '12' })).statusCode).toBe(400);
  });
});

describe('disattivazione', () => {
  it('con un codice valido, registrata nell’audit; poi il login torna in una fase', async () => {
    const u = await nuovoUtente();
    const { chiave } = await attiva(u.cookie);
    prossimoIntervallo();
    expect((await post('/auth/2fa/disattiva', { codice: '000000' }, u.cookie)).statusCode).toBe(
      400,
    );
    const res = await post('/auth/2fa/disattiva', { codice: codiceOra(chiave) }, u.cookie);
    expect(res.statusCode).toBe(204);
    expect(await eventi(u.id, 'due_fattori_disattivata')).toBe(1);
    expect((await login(u.email)).res.json()).toMatchObject({ esito: 'accesso' });
    expect((await post('/auth/2fa/disattiva', { codice: '123456' }, u.cookie)).statusCode).toBe(
      409,
    );
  });

  it('non consentita a chi ha un ruolo che la richiede', async () => {
    const u = await nuovoUtente('admin');
    const { chiave } = await attiva(u.cookie);
    prossimoIntervallo();
    const res = await post('/auth/2fa/disattiva', { codice: codiceOra(chiave) }, u.cookie);
    expect(res.statusCode).toBe(422);
    expect(codiceErrore(res)).toBe('DUE_FATTORI_OBBLIGATORIA');
    expect(await eventi(u.id, 'due_fattori_disattivata')).toBe(0);
  });
});

describe('recupero (F-130)', () => {
  it('nuovi codici di backup con un codice valido: i vecchi non valgono più', async () => {
    const u = await nuovoUtente('admin');
    const { chiave, codiciBackup: vecchi } = await attiva(u.cookie);
    expect(
      codiceErrore(await post('/auth/2fa/codici-backup', { codice: '000000' }, u.cookie)),
    ).toBe('CODICE_NON_VALIDO');
    prossimoIntervallo();
    const res = await post('/auth/2fa/codici-backup', { codice: codiceOra(chiave) }, u.cookie);
    expect(res.statusCode).toBe(200);
    const nuovi = res.json<{ codiciBackup: string[] }>().codiciBackup;
    expect(nuovi).toHaveLength(vecchi.length);
    expect(nuovi.some((c) => vecchi.includes(c))).toBe(false);
    expect(await eventi(u.id, 'due_fattori_codici_rigenerati')).toBe(1);

    const primo = await login(u.email);
    expect(
      (await post('/auth/2fa/verifica', { codice: vecchi[0] ?? '' }, primo.cookie)).statusCode,
    ).toBe(400);
    const secondo = await login(u.email);
    expect(
      (await post('/auth/2fa/verifica', { codice: nuovi[0] ?? '' }, secondo.cookie)).statusCode,
    ).toBe(200);
    // Senza 2FA attiva: 409.
    const d = await nuovoUtente('dipendente');
    expect((await post('/auth/2fa/codici-backup', { codice: '123456' }, d.cookie)).statusCode).toBe(
      409,
    );
  });

  it('reset assistito: sessioni chiuse, attivazione di nuovo richiesta, audit con l’operatore', async () => {
    const { dipendenze } = appTest;
    const u = await nuovoUtente('admin');
    await attiva(u.cookie);
    await login(u.email);
    expect(await sessioni(u.id)).toBeGreaterThan(0);

    const esito = await resetAssistitoDueFattori(dipendenze.db, {
      email: u.email.toUpperCase(),
      operatore: 'Mario (supporto)',
    });
    expect(esito).toMatchObject({ utenteId: u.id });
    expect(await sessioni(u.id)).toBe(0);
    expect((await get('/me', u.cookie)).statusCode).toBe(401);
    // Si entra con la sola password, ma la 2FA va riattivata (ruolo che la richiede).
    const dopo = await login(u.email);
    expect(dopo.res.json()).toMatchObject({ esito: 'accesso' });
    const me = await get('/me', dopo.cookie);
    expect(me.json()).toMatchObject({ dueFattori: { richiesta: true, attiva: false } });
    const [voce] = await admin<{ operatore: string }[]>`
      select operatore from audit_accessi where utente_id = ${u.id} and azione = 'due_fattori_reset'`;
    expect(voce?.operatore).toBe('Mario (supporto)');
    expect(
      await resetAssistitoDueFattori(dipendenze.db, {
        email: 'nessuno@esempio.test',
        operatore: 'x',
      }),
    ).toBeNull();
  });
});
