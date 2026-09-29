import { describe, expect, it } from 'vitest';
import { leggiConfigApi } from './config.js';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://app_user:x@localhost:5432/haccp',
  AUTH_SECRET: 'a'.repeat(32),
  AUTH_BASE_URL: 'http://localhost:5173',
};

describe('leggiConfigApi', () => {
  it('applica i default di host e porta', () => {
    expect(leggiConfigApi(base)).toEqual({
      host: '127.0.0.1',
      porta: 3000,
      dbUrl: base.DATABASE_URL,
      auth: { segreto: base.AUTH_SECRET, baseUrl: base.AUTH_BASE_URL },
      documentazione: true,
    });
  });

  it("espone l'OpenAPI solo fuori produzione, salvo API_DOCS esplicito", () => {
    const docs = (env: Record<string, string>) =>
      leggiConfigApi({ ...base, ...env }).documentazione;
    expect(docs({ NODE_ENV: 'production' })).toBe(false);
    expect(docs({ NODE_ENV: 'production', API_DOCS: 'true' })).toBe(true);
    expect(docs({ NODE_ENV: 'development', API_DOCS: 'false' })).toBe(false);
    expect(() => docs({ API_DOCS: 'si' })).toThrow(/API_DOCS/);
  });

  it('rifiuta un AUTH_SECRET corto o mancante', () => {
    expect(() => leggiConfigApi({ ...base, AUTH_SECRET: 'corto' })).toThrow(/AUTH_SECRET/);
    expect(() => leggiConfigApi({ ...base, AUTH_SECRET: undefined })).toThrow(/AUTH_SECRET/);
  });

  it('rifiuta un AUTH_BASE_URL non valido', () => {
    expect(() => leggiConfigApi({ ...base, AUTH_BASE_URL: 'localhost' })).toThrow(/AUTH_BASE_URL/);
  });
});
