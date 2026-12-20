import { describe, expect, it } from 'vitest';
import { leggiConfigCrm } from './config.js';
import { envProva } from './prova/aiuti.js';

const errore = (extra: Record<string, string | undefined>): string => {
  try {
    leggiConfigCrm(envProva(extra));
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return '';
};

describe('configurazione del CRM (S-39, S-64, S-67, S-71)', () => {
  it('accetta l’ambiente di prova e ricava origine, Host e HSTS', () => {
    const c = leggiConfigCrm(envProva());
    expect(c.origine).toBe('http://crm.localhost:3200');
    expect(c.hostAmmesso).toBe('crm.localhost:3200');
    expect(c.https).toBe(false);
    expect(c.host).toBe('127.0.0.1');
    expect(c.limiteAccessiIndirizzo).toBe(30);
    expect(c.chiaveSegreti).toHaveLength(32);
  });

  it('rifiuta una variabile CRM_ sconosciuta (nessun interruttore nascosto)', () => {
    expect(errore({ CRM_SENZA_SECONDO_FATTORE: '1' })).toContain('CRM_SENZA_SECONDO_FATTORE');
  });

  it('ascolta solo su un indirizzo locale', () => {
    expect(errore({ CRM_HOST: '0.0.0.0' })).toContain('CRM_HOST');
    expect(errore({ CRM_HOST: '::1' })).toBe('');
  });

  it('vuole il ruolo crm_app, mai quello dell’app o del superutente', () => {
    expect(errore({ CRM_DATABASE_URL: 'postgres://app_user:x@127.0.0.1/haccp' })).toContain(
      'CRM_DATABASE_URL',
    );
    expect(errore({ CRM_DATABASE_URL: 'postgres://postgres:x@127.0.0.1/haccp' })).toContain(
      'CRM_DATABASE_URL',
    );
  });

  it('rifiuta segreti corti o uguali e segnaposto, senza ripetere il valore', () => {
    const corto = 'troppo-corto';
    const m = errore({ CRM_SEGRETO: corto });
    expect(m).toContain('CRM_SEGRETO');
    expect(m).not.toContain(corto);
    expect(errore({ CRM_CHIAVE_SEGRETI: 'abc' })).toContain('CRM_CHIAVE_SEGRETI');
    expect(errore({ CRM_SEGRETO: 'DA_COMPILARE_DA_COMPILARE_DA_COMPILARE' })).toContain(
      'segnaposto',
    );
    const uguale = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    expect(errore({ CRM_SEGRETO: uguale, CRM_CHIAVE_SEGRETI: uguale })).toContain(
      'CRM_CHIAVE_SEGRETI',
    );
  });

  it('origine mancante o con percorso: errore', () => {
    expect(errore({ CRM_URL_PUBBLICO: undefined })).toContain('CRM_URL_PUBBLICO');
    expect(errore({ CRM_URL_PUBBLICO: 'http://crm.localhost:3200/crm' })).toContain(
      'CRM_URL_PUBBLICO',
    );
  });

  it('limite per indirizzo: tra 10 e 300, e in produzione mai sopra 30 (S-20, S-71)', () => {
    expect(errore({ CRM_LIMITE_ACCESSI_INDIRIZZO: '9' })).toContain('CRM_LIMITE_ACCESSI_INDIRIZZO');
    expect(errore({ CRM_LIMITE_ACCESSI_INDIRIZZO: '301' })).toContain(
      'CRM_LIMITE_ACCESSI_INDIRIZZO',
    );
    expect(errore({ CRM_LIMITE_ACCESSI_INDIRIZZO: '300' })).toBe('');
    const produzione = { NODE_ENV: 'production', SMTP_URL: 'smtp://127.0.0.1:2525' };
    expect(errore({ ...produzione, CRM_LIMITE_ACCESSI_INDIRIZZO: '31' })).toContain(
      'in produzione',
    );
    expect(errore({ ...produzione, CRM_LIMITE_ACCESSI_INDIRIZZO: '20' })).toBe('');
  });

  it('in produzione servono SMTP e destinatari degli avvisi', () => {
    expect(errore({ NODE_ENV: 'production' })).toContain('SMTP_URL');
    expect(
      errore({ NODE_ENV: 'production', SMTP_URL: 'smtp://127.0.0.1:25', CRM_AVVISI_EMAIL: '' }),
    ).toContain('CRM_AVVISI_EMAIL');
  });

  it('HSTS solo con origine HTTPS', () => {
    expect(leggiConfigCrm(envProva({ CRM_URL_PUBBLICO: 'https://crm.example.test' })).https).toBe(
      true,
    );
  });
});
