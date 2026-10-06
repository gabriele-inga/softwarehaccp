import { describe, expect, it } from 'vitest';
import { CHIAVE_SVILUPPO, leggiConfigApi } from './config.js';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://app_user:x@localhost:5432/haccp',
  AUTH_SECRET: 'a'.repeat(32),
  AUTH_BASE_URL: 'http://localhost:5173',
  DUE_FATTORI_CHIAVE: Buffer.alloc(32, 7).toString('base64'),
  S3_ENDPOINT: 'http://127.0.0.1:9000',
  S3_BUCKET: 'haccp',
  S3_ACCESS_KEY: 'minioadmin',
  S3_SECRET_KEY: 'minioadmin',
};

describe('leggiConfigApi', () => {
  it('applica i default di host e porta', () => {
    expect(leggiConfigApi(base)).toEqual({
      host: '127.0.0.1',
      porta: 3000,
      dbUrl: base.DATABASE_URL,
      auth: { segreto: base.AUTH_SECRET, baseUrl: base.AUTH_BASE_URL },
      chiaveDueFattori: Buffer.alloc(32, 7),
      storage: {
        tipo: 's3',
        endpoint: base.S3_ENDPOINT,
        endpointPubblico: undefined,
        regione: 'us-east-1',
        bucket: 'haccp',
        accessKey: 'minioadmin',
        secretKey: 'minioadmin',
      },
      dimensioneMaxFile: 20 * 1024 * 1024,
      documentazione: true,
      subResponsabili: [],
      log: { livello: 'info', ambiente: 'development' },
      sicurezza: { limitiAccesso: true, hsts: false, trustProxy: false },
      antivirus: false,
    });
  });

  it('F-100: antivirus attivo con CLAMAV_URL valido', () => {
    expect(leggiConfigApi({ ...base, CLAMAV_URL: 'tcp://clamav:3310' }).antivirus).toBe(true);
    expect(() => leggiConfigApi({ ...base, CLAMAV_URL: 'clamav' })).toThrow(/CLAMAV_URL/);
    expect(leggiConfigApi({ ...base, CLAMAV_URL: '' }).antivirus).toBe(false);
  });

  it('F-082: limiti disattivabili solo fuori produzione; proxy fidato', () => {
    expect(
      leggiConfigApi({ ...base, LIMITI_ACCESSO: 'disattivati', TRUST_PROXY: 'true' }).sicurezza,
    ).toEqual({ limitiAccesso: false, hsts: false, trustProxy: true });
    expect(() =>
      leggiConfigApi({ ...base, NODE_ENV: 'production', LIMITI_ACCESSO: 'disattivati' }),
    ).toThrow(/LIMITI_ACCESSO/);
  });

  it('F-015: livello del log e DSN degli errori (validato)', () => {
    expect(
      leggiConfigApi({
        ...base,
        LOG_LEVEL: 'warn',
        ERROR_TRACKING_DSN: 'https://k@glitchtip.esempio.it/3',
        ERROR_TRACKING_AMBIENTE: 'staging',
      }).log,
    ).toEqual({
      livello: 'warn',
      dsnErrori: 'https://k@glitchtip.esempio.it/3',
      ambiente: 'staging',
    });
    expect(() => leggiConfigApi({ ...base, ERROR_TRACKING_DSN: 'sbagliato' })).toThrow(
      /ERROR_TRACKING_DSN/,
    );
    expect(() => leggiConfigApi({ ...base, LOG_LEVEL: 'tanto' })).toThrow(/LOG_LEVEL/);
  });

  it('F-083: legge e valida i sub-responsabili', () => {
    const voce = { nome: 'Fornitore', servizio: 'Hosting', paese: 'Italia' };
    expect(
      leggiConfigApi({ ...base, SUB_RESPONSABILI: JSON.stringify([voce]) }).subResponsabili,
    ).toEqual([voce]);
    expect(() => leggiConfigApi({ ...base, SUB_RESPONSABILI: '[' })).toThrow(/SUB_RESPONSABILI/);
    expect(() => leggiConfigApi({ ...base, SUB_RESPONSABILI: '[{"nome":""}]' })).toThrow(
      /SUB_RESPONSABILI/,
    );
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

  it('richiede una chiave 2FA di 32 byte, non quella di esempio in produzione', () => {
    for (const chiave of [undefined, 'corta', Buffer.alloc(16).toString('base64')]) {
      expect(() => leggiConfigApi({ ...base, DUE_FATTORI_CHIAVE: chiave })).toThrow(
        /DUE_FATTORI_CHIAVE/,
      );
    }
    expect(
      leggiConfigApi({ ...base, DUE_FATTORI_CHIAVE: CHIAVE_SVILUPPO }).chiaveDueFattori,
    ).toHaveLength(32);
    expect(() =>
      leggiConfigApi({ ...base, NODE_ENV: 'production', DUE_FATTORI_CHIAVE: CHIAVE_SVILUPPO }),
    ).toThrow(/DUE_FATTORI_CHIAVE/);
  });

  it('senza S3 fuori produzione i file vanno su disco (F-134); in produzione S3 è obbligatorio', () => {
    const senzaS3 = {
      ...base,
      S3_ENDPOINT: undefined,
      S3_BUCKET: undefined,
      S3_ACCESS_KEY: undefined,
      S3_SECRET_KEY: undefined,
    };
    expect(leggiConfigApi(senzaS3).storage).toEqual({ tipo: 'locale' });
    expect(leggiConfigApi({ ...senzaS3, FILE_CARTELLA: '/tmp/file' }).storage).toEqual({
      tipo: 'locale',
      cartella: '/tmp/file',
    });
    expect(() => leggiConfigApi({ ...senzaS3, NODE_ENV: 'production' })).toThrow(/S3_ENDPOINT/);
    expect(() => leggiConfigApi({ ...senzaS3, S3_ENDPOINT: 'http://127.0.0.1:9000' })).toThrow(
      /vanno impostate insieme/,
    );
  });
});
