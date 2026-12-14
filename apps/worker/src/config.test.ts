import { describe, expect, it } from 'vitest';
import { leggiConfigWorker } from './config.js';

describe('leggiConfigWorker', () => {
  it('usa i default di sviluppo se le variabili mancano', () => {
    expect(leggiConfigWorker({})).toEqual({
      puliziaAuthGiorni: 30,
      email: {
        smtpUrl: 'console://',
        mittente: 'Registri HACCP <noreply@localhost>',
        urlBase: 'http://localhost:5173',
      },
      storage: { tipo: 'locale', cartella: undefined },
      caricamentiInAttesaOre: 24,
      errori: { ambiente: 'development' },
    });
  });

  it('F-015: file del battito e DSN degli errori (validato)', () => {
    const c = leggiConfigWorker({
      WORKER_BATTITO_FILE: '/tmp/battito',
      ERROR_TRACKING_DSN: 'https://k@glitchtip.esempio.it/3',
    });
    expect(c.battitoFile).toBe('/tmp/battito');
    expect(c.errori).toEqual({ dsn: 'https://k@glitchtip.esempio.it/3', ambiente: 'development' });
    expect(() => leggiConfigWorker({ ERROR_TRACKING_DSN: 'no' })).toThrow(/ERROR_TRACKING_DSN/);
  });

  it('F-131: storage S3 se configurato, ore dei caricamenti in attesa', () => {
    const c = leggiConfigWorker({
      S3_ENDPOINT: 'http://minio:9000',
      S3_BUCKET: 'haccp',
      S3_ACCESS_KEY: 'chiave',
      S3_SECRET_KEY: 'segreto-lungo',
      CARICAMENTI_IN_ATTESA_ORE: '48',
    });
    expect(c.storage).toMatchObject({ tipo: 's3', bucket: 'haccp', regione: 'us-east-1' });
    expect(c.caricamentiInAttesaOre).toBe(48);
  });

  it('legge una soglia personalizzata', () => {
    expect(leggiConfigWorker({ PULIZIA_AUTH_GIORNI: '90' }).puliziaAuthGiorni).toBe(90);
  });

  it.each(['0', '-5', '1.5', 'trenta'])('rifiuta PULIZIA_AUTH_GIORNI=%s', (valore) => {
    expect(() => leggiConfigWorker({ PULIZIA_AUTH_GIORNI: valore })).toThrow(/PULIZIA_AUTH_GIORNI/);
  });

  it('legge la cartella delle ancore di audit, se indicata', () => {
    expect(leggiConfigWorker({ ANCORAGGIO_AUDIT_DIR: '/srv/ancore' }).ancoraggioCartella).toBe(
      '/srv/ancore',
    );
    expect(() => leggiConfigWorker({ ANCORAGGIO_AUDIT_DIR: '  ' })).toThrow(/ANCORAGGIO_AUDIT_DIR/);
  });

  it('legge la configurazione email e rifiuta URL SMTP non validi', () => {
    const env = {
      SMTP_URL: 'smtps://utente:segreto@smtp.esempio.it:465',
      EMAIL_MITTENTE: 'Registri HACCP <noreply@esempio.it>',
      AUTH_BASE_URL: 'https://app.esempio.it',
    };
    expect(leggiConfigWorker(env).email).toEqual({
      smtpUrl: env.SMTP_URL,
      mittente: env.EMAIL_MITTENTE,
      urlBase: env.AUTH_BASE_URL,
    });
    expect(() => leggiConfigWorker({ SMTP_URL: 'http://smtp.esempio.it' })).toThrow(/SMTP_URL/);
    expect(leggiConfigWorker({ OPERATORE_EMAIL: 'ops@esempio.it' }).email.operatore).toBe(
      'ops@esempio.it',
    );
    expect(() => leggiConfigWorker({ OPERATORE_EMAIL: 'non-una-email' })).toThrow(
      /OPERATORE_EMAIL/,
    );
  });

  it('console:// ammesso solo fuori produzione (F-133)', () => {
    expect(leggiConfigWorker({ SMTP_URL: 'console://' }).email.smtpUrl).toBe('console://');
    expect(() =>
      leggiConfigWorker({
        NODE_ENV: 'production',
        SMTP_URL: 'console://',
        EMAIL_MITTENTE: 'x <a@b.it>',
        AUTH_BASE_URL: 'https://app.esempio.it',
        OPERATORE_EMAIL: 'op@esempio.it',
      }),
    ).toThrow(/console:\/\/ non ammesso/);
  });

  it('F-333: in produzione file su disco solo in una cartella assoluta, oppure S3', () => {
    const prod = {
      NODE_ENV: 'production',
      SMTP_URL: 'smtp://127.0.0.1:25',
      EMAIL_MITTENTE: 'x <a@b.it>',
      AUTH_BASE_URL: 'https://app.esempio.it',
      OPERATORE_EMAIL: 'op@esempio.it',
    };
    expect(() => leggiConfigWorker(prod)).toThrow(/FILE_CARTELLA/);
    expect(() => leggiConfigWorker({ ...prod, FILE_CARTELLA: 'file' })).toThrow(/FILE_CARTELLA/);
    expect(leggiConfigWorker({ ...prod, FILE_CARTELLA: '/var/lib/haccp/file' }).storage).toEqual({
      tipo: 'locale',
      cartella: '/var/lib/haccp/file',
    });
  });

  it('F-092: controllo del disco solo con DISCO_CARTELLE (percorsi assoluti), soglia 85 di default', () => {
    expect(leggiConfigWorker({}).disco).toBeUndefined();
    expect(leggiConfigWorker({ DISCO_CARTELLE: '' }).disco).toBeUndefined();
    expect(leggiConfigWorker({ DISCO_CARTELLE: '/,/var/lib/haccp' }).disco).toEqual({
      cartelle: ['/', '/var/lib/haccp'],
      sogliaPercento: 85,
    });
    expect(
      leggiConfigWorker({ DISCO_CARTELLE: '/', DISCO_SOGLIA_PERCENTO: '90' }).disco?.sogliaPercento,
    ).toBe(90);
    expect(() => leggiConfigWorker({ DISCO_CARTELLE: 'var/lib' })).toThrow(/DISCO_CARTELLE/);
    expect(() => leggiConfigWorker({ DISCO_CARTELLE: '/', DISCO_SOGLIA_PERCENTO: '100' })).toThrow(
      /DISCO_SOGLIA_PERCENTO/,
    );
  });

  it('in produzione SMTP, mittente e URL pubblico sono obbligatori', () => {
    expect(() => leggiConfigWorker({ NODE_ENV: 'production' })).toThrow(
      /SMTP_URL.*EMAIL_MITTENTE.*AUTH_BASE_URL.*OPERATORE_EMAIL/,
    );
  });
});
