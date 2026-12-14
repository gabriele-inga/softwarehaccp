/**
 * F-334: «oggi» è il giorno di Europe/Rome (`dataLocale`), mai la data UTC di adesso: tra la
 * mezzanotte e l'una (le due con l'ora legale) la data UTC è ancora quella di ieri. Il test
 * cerca in tutto il codice (anche nei test) le forme che prendono la data UTC dell'istante
 * corrente; l'aritmetica sui giorni di calendario (`new Date('…T12:00:00Z')`) resta ammessa.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataLocale } from './pianificazione.js';

const RADICE = join(import.meta.dirname, '../../..');
const CARTELLE = [
  'apps/api/src',
  'apps/web/src',
  'apps/worker/src',
  'packages',
  'demo',
  'e2e/test',
];
const OGGI_UTC = [
  /new Date\(\)\.toISOString\(\)\.(slice|substring)\(0, ?10\)/,
  /new Date\(Date\.now\(\)[^;\n]*?\)\.toISOString\(\)\.(slice|substring)\(0, ?10\)/,
  /new Date\(\)\.toISOString\(\)\.split\('T'\)/,
];

function sorgenti(cartella: string): string[] {
  return readdirSync(cartella, { withFileTypes: true }).flatMap((voce) => {
    const percorso = join(cartella, voce.name);
    if (voce.isDirectory())
      return ['node_modules', 'dist', 'migrations'].includes(voce.name) ? [] : sorgenti(percorso);
    return /\.tsx?$/.test(voce.name) ? [percorso] : [];
  });
}

describe('F-334: oggi nel fuso di Europe/Rome', () => {
  it('dataLocale dopo la mezzanotte italiana dà già il giorno dopo', () => {
    // Inverno (UTC+1) ed estate (UTC+2): alle 23:30 UTC in Italia è già domani.
    expect(dataLocale(new Date('2026-12-14T23:30:00.000Z'))).toBe('2026-12-15');
    expect(dataLocale(new Date('2026-07-14T22:30:00.000Z'))).toBe('2026-07-15');
    expect(dataLocale(new Date('2026-12-14T22:59:00.000Z'))).toBe('2026-12-14');
  });

  it("nessun «oggi» calcolato con la data UTC dell'istante corrente", () => {
    const trovati = CARTELLE.flatMap((c) => sorgenti(join(RADICE, c))).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((riga, i) =>
          OGGI_UTC.some((r) => r.test(riga)) ? [`${relative(RADICE, file)}:${String(i + 1)}`] : [],
        ),
    );
    expect(trovati).toEqual([]);
  });
});
