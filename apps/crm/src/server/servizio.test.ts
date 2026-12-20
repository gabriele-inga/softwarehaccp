/** F-343: controlli comuni a ogni richiesta, intestazioni, pagina e rotte pubbliche. */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  type ServizioProva,
} from './prova/aiuti.js';
import { ROTTE_PUBBLICHE } from './rotte-pubbliche.js';

let s: ServizioProva;

beforeAll(async () => {
  const web = mkdtempSync(join(tmpdir(), 'crm-web-'));
  mkdirSync(join(web, 'assets'));
  writeFileSync(join(web, 'index.html'), '<!doctype html><title>CRM</title>');
  writeFileSync(join(web, 'assets', 'pagina.js'), 'console.log(1)');
  writeFileSync(join(web, '.segreto'), 'non deve uscire');
  s = await creaServizioProva({
    env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
    app: { cartellaWeb: web },
  });
});
afterAll(async () => {
  await s.chiudi();
});

describe('servizio', () => {
  it('le sole rotte senza sessione sono quelle di ROTTE_PUBBLICHE (S-01, S-23)', async () => {
    const pubbliche: string[] = [];
    for (const { metodo, percorso } of s.app.elencoRotte) {
      if (metodo === 'OPTIONS') continue;
      const url = percorso
        .replace(':id', '00000000-0000-4000-8000-000000000000')
        .replace('/*', '/x');
      const r = await s.chiedi(metodo, url, { corpo: {} });
      if (r.statusCode !== 401) pubbliche.push(`${metodo} ${percorso}`);
    }
    expect(pubbliche.sort()).toEqual([...ROTTE_PUBBLICHE].sort());
  });

  it('una rotta inesistente sotto /api senza sessione: 401, non 404 (S-24)', async () => {
    const r = await s.chiedi('GET', '/api/non-esiste');
    expect(r.statusCode).toBe(401);
    expect(r.json()).toEqual({
      errore: { codice: 'NON_AUTENTICATO', messaggio: 'Accesso richiesto' },
    });
  });

  it('Host sconosciuto: rifiutato anche sulle rotte pubbliche (S-26)', async () => {
    for (const [metodo, url] of [
      ['GET', '/'],
      ['POST', '/api/accesso/password'],
    ] as const) {
      const r = await s.chiedi(metodo, url, {
        intestazioni: { host: 'attaccante.example:3200' },
        corpo: {},
      });
      expect(r.statusCode).toBe(400);
    }
  });

  it('modifiche senza Origin, con Origin diversa, senza intestazione o da modulo: 403 (S-25, S-28)', async () => {
    const casi: Record<string, string | undefined>[] = [
      { origin: undefined },
      { origin: 'http://attaccante.example' },
      { 'x-requested-with': undefined },
      { 'content-type': 'application/x-www-form-urlencoded' },
      { 'content-type': 'multipart/form-data; boundary=x' },
      { 'content-type': 'text/plain' },
    ];
    for (const intestazioni of casi) {
      const r = await s.chiedi('POST', '/api/accesso/password', {
        intestazioni,
        corpo: { email: 'a@example.test', password: 'x' },
      });
      expect(r.statusCode).toBe(403);
    }
  });

  it('chiavi sconosciute nel corpo: 400 (S-33)', async () => {
    const r = await s.chiedi('POST', '/api/accesso/password', {
      corpo: { email: 'a@example.test', password: 'x', operatoreId: 'y' },
    });
    expect(r.statusCode).toBe(400);
  });

  it('intestazioni di sicurezza su dati, errori e pagina; niente CORS né Server (S-27, S-29, S-31)', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const risposte = [
      await s.chiedi('GET', '/api/sessione', { cookie }),
      await s.chiedi('GET', '/api/sessione'),
      await s.chiedi('POST', '/api/accesso/password', { corpo: '{rotto' }),
      await s.chiedi('GET', '/'),
      await s.chiedi('GET', '/assets/pagina.js'),
      await s.chiedi('OPTIONS', '/api/sessione', {
        intestazioni: { origin: 'http://altro.example', 'access-control-request-method': 'POST' },
      }),
    ];
    for (const r of risposte) {
      const h = r.headers;
      expect(String(h['content-security-policy'])).toContain("default-src 'none'");
      expect(String(h['content-security-policy'])).toContain("frame-ancestors 'none'");
      expect(String(h['content-security-policy'])).not.toMatch(/unsafe-|https?:/);
      expect(h['x-frame-options']).toBe('DENY');
      expect(h['x-content-type-options']).toBe('nosniff');
      expect(h['referrer-policy']).toBe('no-referrer');
      expect(h['x-robots-tag']).toBe('noindex, nofollow');
      expect(h['cache-control']).toBe('no-store');
      expect(h['strict-transport-security']).toBeUndefined(); // origine HTTP
      expect(h.server).toBeUndefined();
      expect(h['x-powered-by']).toBeUndefined();
      expect(Object.keys(h).filter((k) => k.startsWith('access-control-'))).toEqual([]);
      expect(r.body).not.toMatch(/at \/|node_modules|SELECT|fastify/i);
    }
    expect(String(risposte[3]?.headers['content-security-policy'])).toContain("script-src 'self'");
  });

  it('HSTS quando l’origine è HTTPS', async () => {
    const h = await creaServizioProva({ env: { CRM_URL_PUBBLICO: 'https://crm.example.test' } });
    try {
      const r = await h.chiedi('GET', '/api/sessione', {
        intestazioni: { host: 'crm.example.test' },
      });
      expect(r.statusCode).toBe(401);
      expect(r.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    } finally {
      await h.chiudi();
    }
  });

  it('pagina: file noti, ripiego su index.html, file nascosti e /api esclusi (C-11)', async () => {
    const pagina = await s.chiedi('GET', '/clienti/123');
    expect(pagina.statusCode).toBe(200);
    expect(pagina.body).toContain('<title>CRM</title>');
    expect((await s.chiedi('GET', '/assets/pagina.js')).statusCode).toBe(200);
    for (const url of [
      '/.segreto',
      '/assets/../.segreto',
      '/%2e%2e/%2e%2e/etc/passwd',
      '/assets/manca.js',
      '/assets/',
    ]) {
      const r = await s.chiedi('GET', url);
      expect(r.body).not.toContain('non deve uscire');
      // O non trovato, o la pagina di ripiego: mai un file fuori dall'elenco.
      if (r.statusCode === 200) expect(r.body).toContain('<title>CRM</title>');
      else expect(r.statusCode).toBe(404);
    }
    expect((await s.chiedi('GET', '/api/')).statusCode).toBe(401);
  });

  it('il 404 non ripete il percorso', async () => {
    const r = await s.chiedi('GET', '/assets/<script>.js');
    expect(r.statusCode).toBe(404);
    expect(r.body).not.toContain('script');
  });
});
