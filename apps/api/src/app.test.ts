import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../test/app-test.js';

describe('api', () => {
  const { app, chiudi } = creaAppTest();
  afterAll(chiudi);

  it('GET /api/v1/ping risponde ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/ping' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('F-083: GET /api/v1/info/legali è pubblica (elenco vuoto se non configurato)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/info/legali' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ subResponsabili: [] });
  });

  it('rotta inesistente → 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/non-esiste' });
    expect(res.statusCode).toBe(404);
  });

  it('mutazione senza header anti-CSRF → 403, prima di qualsiasi altra elaborazione', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'x@esempio.test', password: 'qualsiasi' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({
      errore: { codice: 'CSRF', messaggio: 'Richiesta non consentita' },
    });
  });

  it('header anti-CSRF con valore errato → 403', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { 'x-requested-with': 'XMLHttpRequest' },
    });
    expect(res.statusCode).toBe(403);
  });
});
