/** Header di sicurezza della PWA (F-082). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { intestazioniSicurezzaWeb } from './sicurezza-web.js';

describe('header di sicurezza della PWA', () => {
  it('CSP senza script inline, frame-ancestors none; storage S3 ammesso se configurato', () => {
    const base = intestazioniSicurezzaWeb({});
    const csp = base['content-security-policy'] ?? '';
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self';");
    expect(base['permissions-policy']).toBe(
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    );
    expect(base['strict-transport-security']).toBeUndefined();

    const s3 = intestazioniSicurezzaWeb({
      origineStorage: 'https://files.esempio.it/bucket',
      hsts: true,
    });
    expect(s3['content-security-policy']).toContain("connect-src 'self' https://files.esempio.it;");
    expect(s3['content-security-policy']).toContain(
      "img-src 'self' data: blob: https://files.esempio.it;",
    );
    expect(s3['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  });

  it('index.html non ha script inline (la CSP non li ammette)', () => {
    const html = readFileSync(join(import.meta.dirname, '../index.html'), 'utf8');
    for (const tag of html.match(/<script[^>]*>/g) ?? []) expect(tag).toMatch(/\bsrc=/);
  });

  it('il Caddyfile di produzione (F-090, F-333) applica gli stessi header della PWA', () => {
    const caddy = readFileSync(
      join(import.meta.dirname, '../../../infra/vps/Caddyfile'),
      'utf8',
    ).toLowerCase();
    for (const [nome, valore] of Object.entries(intestazioniSicurezzaWeb({}))) {
      expect(caddy, nome).toContain(`${nome} "${valore.toLowerCase()}"`);
    }
    expect(caddy).toContain('strict-transport-security "max-age=31536000; includesubdomains"');
  });
});
