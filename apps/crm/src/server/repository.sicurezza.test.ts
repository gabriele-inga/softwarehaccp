/**
 * crm-sicurezza, cancello della fase 2: prove statiche sui file del repository
 * (docs/security/threat-crm.md).
 *
 * S-63 il CRM e il programma non si importano a vicenda; il CRM non usa il contesto dell'app
 * S-70 niente email vere, indirizzi pubblici o chiavi private nei file del CRM
 * S-71 lo script della demo non contiene credenziali fisse
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RADICE = fileURLToPath(new URL('../../../../', import.meta.url));

/** File tracciati, più quelli nuovi non ignorati: la prova vale anche prima del commit. */
function file(...percorsi: string[]): string[] {
  return execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...percorsi],
    { cwd: RADICE, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  )
    .split('\0')
    .filter((f) => f !== '' && existsSync(join(RADICE, f)));
}
const testo = (f: string) => readFileSync(join(RADICE, f), 'utf8');
const eCodice = (f: string) => /\.tsx?$/.test(f);
const eProva = (f: string) => /\.test\.tsx?$/.test(f) || /\/(prova|test)\//.test(f);

/** Moduli nominati da `import`, `export … from`, `import()`. */
const moduli = (t: string) =>
  [...t.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"\n]+)['"]/g)].map((m) => m[1] ?? '');

describe('S-63: due servizi separati', () => {
  it('apps/crm non importa il programma e non esce dalla sua cartella', () => {
    const sorgenti = file('apps/crm').filter(eCodice);
    expect(sorgenti.length).toBeGreaterThan(50);
    for (const f of sorgenti) {
      for (const m of moduli(testo(f))) {
        expect(m, f).not.toMatch(/^@haccp\/(api|worker|web|demo)(\/|$)/);
        if (m.startsWith('.')) {
          const arrivo = relative(join(RADICE, 'apps/crm'), join(RADICE, dirname(f), m));
          expect(arrivo.startsWith('..'), `${f} → ${m}`).toBe(false);
        }
      }
    }
  });

  it('dal pacchetto del database il CRM prende solo la parte `crm`', () => {
    for (const f of file('apps/crm').filter((x) => eCodice(x) && !eProva(x))) {
      const t = testo(f);
      expect(t, f).not.toMatch(/\bwith(Tenant|Utente|Sistema)\w*\b|app\.(tenant_id|user_id|sedi)/);
      for (const m of t.matchAll(/import\s+([^;]*?)\s+from\s+['"]@haccp\/db[^'"]*['"]/g)) {
        expect(m[1]?.replace(/\s+/g, ' '), f).toBe('{ crm }');
      }
    }
  });

  it('api, worker e web non importano e non nominano il servizio del CRM', () => {
    for (const f of file('apps/api', 'apps/worker', 'apps/web').filter(eCodice)) {
      for (const m of moduli(testo(f)))
        expect(m, f).not.toMatch(/@haccp\/crm|apps\/crm|\.\.\/crm\//);
    }
    for (const app of ['api', 'worker', 'web']) {
      expect(testo(`apps/${app}/package.json`)).not.toContain('@haccp/crm');
    }
    const dipendenze = JSON.parse(testo('apps/crm/package.json')) as {
      dependencies: Record<string, string>;
    };
    expect(
      Object.keys(dipendenze.dependencies)
        .filter((d) => d.startsWith('@haccp/'))
        .sort(),
    ).toEqual(['@haccp/db', '@haccp/shared', '@haccp/ui']);
  });
});

describe('S-70, S-71: niente di vero nel repository pubblico', () => {
  const DEL_CRM = [
    'apps/crm',
    'packages/db/src/crm',
    'packages/db/migrations/*crm*',
    'demo/crm.ts',
    'demo/smtp-crm.ts',
    'demo/dati/crm.ts',
    'e2e/crm',
    'infra/vps/*crm*',
    'docs/12-crm.md',
    'docs/security/threat-crm.md',
  ];
  const DOMINIO_FINTO = /(^|\.)(example|test|invalid|localhost|example\.(com|org|net))$/i;
  /** Reti locali, private e di documentazione o di laboratorio (RFC 1918, 5737, 2544). */
  const INDIRIZZO_FINTO =
    /^(0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|192\.0\.2\.|198\.1[89]\.|198\.51\.100\.|203\.0\.113\.)/;

  it('email solo su domini di esempio, nessun indirizzo pubblico, nessuna chiave privata', () => {
    const elenco = file(...DEL_CRM).filter((f) => !/\.(png|ico|woff2?)$/.test(f));
    expect(elenco.length).toBeGreaterThan(80);
    for (const f of elenco) {
      // Le versioni dei browser (`Chrome/131.0.0.0`) hanno la forma di un indirizzo.
      const t = testo(f).replace(/\b[A-Za-z]+\/\d+(\.\d+){3}\b/g, '');
      for (const [, dominio] of t.matchAll(/[\w.%+-]+@((?:[a-z0-9-]+\.)+[a-z]{2,})\b/gi)) {
        expect(dominio, f).toMatch(DOMINIO_FINTO);
      }
      for (const [ip] of t.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)) {
        expect(ip, f).toMatch(INDIRIZZO_FINTO);
      }
      expect(/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t), f).toBe(false);
    }
  });

  it('la demo non contiene credenziali fisse: le genera a ogni avvio', () => {
    const demo = testo('demo/crm.ts');
    expect(demo).not.toMatch(
      /\b(password|segreto|chiave|credenziale|token|totp)\w*['"]?\s*[:=]\s*['"][^'"]+['"]/i,
    );
    expect(demo).toContain('randomBytes(');
  });
});
