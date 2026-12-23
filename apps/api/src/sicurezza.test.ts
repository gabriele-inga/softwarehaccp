/**
 * F-082: header di sicurezza, anti-CSRF verificato su tutte le mutazioni, limiti di frequenza
 * sulle rotte di accesso e blocco temporaneo dell'account dopo troppi login falliti.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest, CSRF } from '../test/app-test.js';
import { codiceErrore, scenario } from '../test/scenario.js';
import { LIMITE_EXPORT } from './export/rotte.js';
import {
  BLOCCO_ACCOUNT,
  LIMITI_PER_IP,
  LOGIN_FALLITI_PER_IP_PREDEFINITO,
  Limitatore,
  RECUPERO_PER_EMAIL,
} from './sicurezza.js';

const appTest = creaAppTest({ limitiAccesso: true, hsts: true });
// F-410: soglia piccola dei login falliti per indirizzo, per provarla in pochi tentativi.
const FALLITI_PER_IP = 5;
const conSogliaPiccola = creaAppTest({ limitiAccesso: true, loginFallitiPerIp: FALLITI_PER_IP });
// F-410: come sul VPS, l'api crede all'X-Forwarded-For solo del proxy sulla stessa macchina.
const dietroCaddy = creaAppTest({ limitiAccesso: true, fastify: { trustProxy: 'loopback' } });
afterAll(async () => {
  await appTest.chiudi();
  await conSogliaPiccola.chiudi();
  await dietroCaddy.chiudi();
});
const { app } = appTest;

/** Utente con l'email già confermata, pronto per il login. */
async function utenteConPassword(email: string, password: string) {
  const reg = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/registrazione',
    headers: CSRF,
    payload: { email, password, nome: 'B' },
    remoteAddress: `10.9.${String(Math.floor(Math.random() * 250))}.1`,
  });
  expect(reg.statusCode).toBe(201);
  await appTest.admin`update utente set email_verificata = true where email = ${email}`;
}

const rotte: { method: string; url: string }[] = [];
app.addHook('onRoute', (r) => {
  for (const m of [r.method].flat()) rotte.push({ method: m, url: r.url });
});

const login = (email: string, password: string, ip = '10.0.0.1') =>
  app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: CSRF,
    payload: { email, password },
    remoteAddress: ip,
  });

describe('sicurezza', () => {
  it('header di sicurezza su api e controlli di salute, HSTS se richiesto', async () => {
    for (const url of ['/health', '/api/v1/info/legali', '/api/v1/non-esiste']) {
      const res = await app.inject({ url });
      expect(res.headers['content-security-policy']).toBe(
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      );
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['permissions-policy']).toContain('camera=()');
      expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    }
  });

  it('anti-CSRF: ogni mutazione senza header è rifiutata prima di qualsiasi altra verifica', async () => {
    await app.ready();
    const mutazioni = rotte.filter((r) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method));
    expect(mutazioni.length).toBeGreaterThan(100);
    for (const r of mutazioni) {
      const url = r.url.replace(/:[A-Za-z]+/g, randomUUID());
      const res = await app.inject({ method: r.method as 'POST', url, payload: {} });
      expect(res.statusCode, `${r.method} ${r.url}`).toBe(403);
      expect(codiceErrore(res), `${r.method} ${r.url}`).toBe('CSRF');
    }
  });

  it('F-410: i colleghi sullo stesso wifi entrano tutti, anche dopo qualche password sbagliata', async () => {
    expect(LIMITI_PER_IP['/api/v1/auth/login']).toBeUndefined();
    const password = 'una-password-lunga-1';
    const colleghi = Array.from({ length: 3 }, () => `wifi-${randomUUID()}@esempio.test`);
    for (const email of colleghi) await utenteConPassword(email, password);
    // Inizio turno: 40 accessi riusciti dallo stesso indirizzo (prima il limite era 30).
    for (let i = 0; i < 40; i++) {
      const email = colleghi[i % colleghi.length] ?? '';
      expect((await login(email, password, '10.3.0.1')).statusCode).toBe(200);
    }
    // Qualche password sbagliata di un collega non ferma gli altri.
    for (let i = 0; i < 5; i++) {
      expect((await login(colleghi[0] ?? '', 'sbagliata', '10.3.0.1')).statusCode).toBe(401);
    }
    expect((await login(colleghi[1] ?? '', password, '10.3.0.1')).statusCode).toBe(200);
    expect((await login(colleghi[0] ?? '', password, '10.3.0.1')).statusCode).toBe(200);
    expect(LOGIN_FALLITI_PER_IP_PREDEFINITO).toBeGreaterThan(BLOCCO_ACCOUNT.massimo);
  });

  it('F-410: troppi login falliti da un indirizzo su email diverse ⇒ 429 con Retry-After', async () => {
    const loginDa = (email: string, ip: string) =>
      conSogliaPiccola.app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: CSRF,
        payload: { email, password: 'x' },
        remoteAddress: ip,
      });
    for (let i = 0; i < FALLITI_PER_IP; i++) {
      expect((await loginDa(`ip-${String(i)}@esempio.test`, '10.0.0.9')).statusCode).toBe(401);
    }
    const oltre = await loginDa('ip-oltre@esempio.test', '10.0.0.9');
    expect(oltre.statusCode).toBe(429);
    expect(codiceErrore(oltre)).toBe('TROPPI_TENTATIVI');
    expect(Number(oltre.headers['retry-after'])).toBeGreaterThan(0);
    // Un altro indirizzo non è toccato.
    expect((await loginDa('ip-altro@esempio.test', '10.0.0.10')).statusCode).toBe(401);
  });

  it('F-410: dietro il proxy locale l’indirizzo letto è quello del cliente, non falsificabile', async () => {
    const ipRegistrato = async (remoteAddress: string, inoltrato: string) => {
      const email = `proxy-${randomUUID()}@esempio.test`;
      const res = await dietroCaddy.app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { ...CSRF, 'x-forwarded-for': inoltrato },
        payload: { email, password: 'x' },
        remoteAddress,
      });
      expect(res.statusCode).toBe(401);
      const [r] = await dietroCaddy.admin<{ ip: string | null }[]>`
        select ip from audit_accessi where azione = 'login_fallito' and email = ${email}`;
      return r?.ip;
    };
    // Caddy (127.0.0.1) aggiunge l'indirizzo del cliente in fondo all'header.
    expect(await ipRegistrato('127.0.0.1', '203.0.113.7')).toBe('203.0.113.7');
    // Un valore scritto dal cliente prima di quello di Caddy non conta.
    expect(await ipRegistrato('127.0.0.1', '198.51.100.99, 203.0.113.8')).toBe('203.0.113.8');
    // Senza passare dal proxy l'header si ignora.
    expect(await ipRegistrato('198.51.100.4', '203.0.113.9')).toBe('198.51.100.4');
  });

  it('blocco dell’account dopo i login falliti, anche da indirizzi diversi; altre email libere', async () => {
    const email = `blocco-${randomUUID()}@esempio.test`;
    const password = 'una-password-lunga-1';
    const reg = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/registrazione',
      headers: CSRF,
      payload: { email, password, nome: 'B' },
      remoteAddress: '10.1.0.1',
    });
    expect(reg.statusCode).toBe(201);
    // Un accesso riuscito azzera i fallimenti precedenti.
    expect((await login(email, 'sbagliata', '10.1.0.2')).statusCode).toBe(401);
    expect((await login(email, password, '10.1.0.2')).statusCode).toBe(200);
    for (let i = 0; i < BLOCCO_ACCOUNT.massimo; i++) {
      expect((await login(email, 'sbagliata', `10.1.1.${String(i)}`)).statusCode).toBe(401);
    }
    // Ora anche la password giusta è respinta finché dura il blocco.
    const bloccato = await login(email, password, '10.1.2.1');
    expect(bloccato.statusCode).toBe(429);
    expect(codiceErrore(bloccato)).toBe('ACCOUNT_BLOCCATO');
    // Stessa risposta per un'email inesistente bloccata: nessun indizio sull'account.
    const inesistente = `nessuno-${randomUUID()}@esempio.test`;
    for (let i = 0; i < BLOCCO_ACCOUNT.massimo; i++) await login(inesistente, 'x', '10.1.3.1');
    expect(codiceErrore(await login(inesistente, 'x', '10.1.3.2'))).toBe('ACCOUNT_BLOCCATO');
    expect((await login(`libera-${randomUUID()}@esempio.test`, 'x', '10.1.4.1')).statusCode).toBe(
      401,
    );
  });

  it('recupero password: limite per email', async () => {
    const email = `recupero-${randomUUID()}@esempio.test`;
    const chiedi = (ip: string) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/password/recupero',
        headers: CSRF,
        payload: { email },
        remoteAddress: ip,
      });
    for (let i = 0; i < RECUPERO_PER_EMAIL.massimo; i++) {
      expect((await chiedi(`10.2.0.${String(i)}`)).statusCode).toBe(204);
    }
    expect((await chiedi('10.2.1.1')).statusCode).toBe(429);
  });

  it('limitatore: finestra fissa che si riapre allo scadere', () => {
    let ora = 0;
    const l = new Limitatore(() => ora);
    const limite = { massimo: 2, finestraSecondi: 60 };
    expect(l.consuma('k', limite)).toBeNull();
    expect(l.consuma('k', limite)).toBeNull();
    expect(l.consuma('k', limite)).toBe(60);
    ora = 30_000;
    expect(l.bloccato('k', limite)).toBe(30);
    ora = 60_000;
    expect(l.consuma('k', limite)).toBeNull();
  });

  it('404: indirizzo inesistente nel formato standard, senza ripetere il percorso', async () => {
    // GET verso una rotta che non esiste: non più il 404 predefinito di Fastify.
    const get = await app.inject({ url: '/api/v1/non-esiste-affatto' });
    expect(get.statusCode).toBe(404);
    expect(codiceErrore(get)).toBe('NON_TROVATO');
    expect(get.json<{ errore: { messaggio: string } }>().errore.messaggio).toBe(
      'Risorsa non trovata',
    );
    // Il corpo non ripete il percorso richiesto né svela il framework.
    expect(get.body).not.toContain('non-esiste-affatto');
    expect(get.body.toLowerCase()).not.toContain('route');
    // Anche un POST con l'header anti-CSRF (senza sarebbe 403 prima) verso un percorso assente.
    const post = await app.inject({
      method: 'POST',
      url: '/api/v1/manca/del/tutto',
      headers: CSRF,
      payload: {},
    });
    expect(post.statusCode).toBe(404);
    expect(codiceErrore(post)).toBe('NON_TROVATO');
    expect(post.body).not.toContain('manca/del/tutto');
  });

  it('freno sulle esportazioni per utente autenticato: oltre la soglia 429', async () => {
    const { chiama, azienda } = scenario(appTest);
    const { t, amministratore } = await azienda();
    // Entro la soglia ogni richiesta è accodata (202).
    for (let i = 0; i < LIMITE_EXPORT.massimo; i++) {
      expect(
        (await chiama('POST', `${t}/export`, amministratore, { tipo: 'prova' })).statusCode,
        `richiesta ${String(i)}`,
      ).toBe(202);
    }
    // Oltre la soglia: 429 con Retry-After.
    const oltre = await chiama('POST', `${t}/export`, amministratore, { tipo: 'prova' });
    expect(oltre.statusCode).toBe(429);
    expect(codiceErrore(oltre)).toBe('TROPPI_TENTATIVI');
    expect(Number(oltre.headers['retry-after'])).toBeGreaterThan(0);
    // Il freno è per utente: un altro utente autenticato non è toccato.
    const altra = await azienda();
    expect(
      (await chiama('POST', `${altra.t}/export`, altra.amministratore, { tipo: 'prova' }))
        .statusCode,
    ).toBe(202);
  });
});
