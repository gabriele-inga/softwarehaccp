import { describe, expect, it } from 'vitest';
import { leggiConfigDb } from './config.js';

const DEV = 'postgres://u:p@localhost:5432/haccp';
const TEST = 'postgres://u:p@localhost:5432/haccp_test';

describe('leggiConfigDb', () => {
  it('in sviluppo usa DATABASE_URL', () => {
    expect(leggiConfigDb({ DATABASE_URL: DEV, DATABASE_URL_TEST: TEST })).toEqual({ url: DEV });
  });

  it('in test usa DATABASE_URL_TEST', () => {
    expect(leggiConfigDb({ NODE_ENV: 'test', DATABASE_URL: DEV, DATABASE_URL_TEST: TEST })).toEqual(
      { url: TEST },
    );
  });

  it('in test senza DATABASE_URL_TEST fallisce invece di usare il DB di sviluppo', () => {
    expect(() => leggiConfigDb({ NODE_ENV: 'test', DATABASE_URL: DEV })).toThrow(
      /DATABASE_URL_TEST mancante/,
    );
  });

  it("espone l'URL admin solo se configurato", () => {
    const ADMIN = 'postgres://root:x@localhost:5432/postgres';
    expect(leggiConfigDb({ DATABASE_URL: DEV, DATABASE_ADMIN_URL: ADMIN })).toEqual({
      url: DEV,
      urlAdmin: ADMIN,
    });
  });

  it('rifiuta URL mancanti o non postgres', () => {
    expect(() => leggiConfigDb({})).toThrow(/DATABASE_URL/);
    expect(() => leggiConfigDb({ DATABASE_URL: 'mysql://localhost/x' })).toThrow(/postgres:\/\//);
  });
});
