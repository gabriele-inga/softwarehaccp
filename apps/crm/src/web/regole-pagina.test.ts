import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regole di sicurezza delle pagine che si possono controllare leggendo i sorgenti (docs/12-crm.md
 * §6.7 e §8): niente archivi del browser, niente stili o script in linea (la CSP del servizio non
 * ha `unsafe-inline`), niente HTML iniettato, niente risorse esterne.
 */
const RADICE = import.meta.dirname;
const INDICE = join(RADICE, '../../index.html');

function sorgenti(cartella: string): string[] {
  return readdirSync(cartella, { withFileTypes: true }).flatMap((voce) => {
    const percorso = join(cartella, voce.name);
    if (voce.isDirectory()) return sorgenti(percorso);
    return /\.(ts|tsx|css|js)$/.test(voce.name) && !/\.test\.tsx?$/.test(voce.name)
      ? [percorso]
      : [];
  });
}

/** Solo il codice delle pagine: le prove e i loro aiuti possono nominare ciò che è vietato. */
const FILE = sorgenti(RADICE).filter((f) => !relative(RADICE, f).startsWith('test'));

function violazioni(regola: RegExp): string[] {
  return FILE.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .flatMap((riga, i) =>
        regola.test(riga) ? [`${relative(RADICE, f)}:${String(i + 1)}: ${riga.trim()}`] : [],
      ),
  );
}

describe('regole delle pagine del CRM', () => {
  it('ci sono sorgenti da controllare', () => {
    expect(FILE.length).toBeGreaterThan(10);
  });

  it('niente archivi del browser: localStorage, sessionStorage, indexedDB, cookie', () => {
    expect(
      violazioni(/\b(localStorage|sessionStorage|indexedDB)\s*[.[]|document\.cookie|caches\.open/),
    ).toEqual([]);
  });

  it('niente stili in linea né HTML iniettato nei componenti', () => {
    expect(violazioni(/\sstyle=\{|dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(/)).toEqual([]);
  });

  it('niente risorse esterne: nessun indirizzo http(s) nel codice delle pagine', () => {
    // Gli spazi dei nomi XML (`xmlns`) non sono indirizzi da scaricare.
    const trovate = violazioni(/https?:\/\//).filter((v) => !/xmlns(:\w+)?=/.test(v));
    expect(trovate).toEqual([]);
  });

  it('index.html: nessuno script o stile in linea, nessuna risorsa esterna', () => {
    const html = readFileSync(INDICE, 'utf8');
    const script = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(script.length).toBeGreaterThan(0);
    for (const [, attributi, contenuto] of script) {
      expect(attributi).toMatch(/\bsrc="\/[^/"][^"]*"/);
      expect((contenuto ?? '').trim()).toBe('');
    }
    expect(html).not.toMatch(/<style\b|\sstyle=|\son[a-z]+=/);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  });
});
