import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';

describe('api', () => {
  const app = buildApp();
  afterAll(() => app.close());

  it('GET /api/v1/ping risponde ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/ping' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('rotta inesistente → 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/non-esiste' });
    expect(res.statusCode).toBe(404);
  });
});
