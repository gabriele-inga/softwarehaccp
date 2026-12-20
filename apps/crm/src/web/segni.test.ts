import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `@haccp/ui` disegna i segni dei controlli con SVG `data:` dentro il CSS. La CSP del CRM
 * (`img-src 'self'`) li bloccherebbe, quindi `stili.css` li sostituisce con file: questa prova
 * tiene le copie uguali all'originale e si accorge di un segno nuovo.
 */
const RADICE = import.meta.dirname;
const originale = readFileSync(join(RADICE, '../../../../packages/ui/src/controlli.css'), 'utf8');
const stili = readFileSync(join(RADICE, 'stili.css'), 'utf8');

const segni = [...originale.matchAll(/--segno-([\w-]+): url\("data:image\/svg\+xml,([^"]+)"\)/g)];

describe('segni dei controlli senza `data:`', () => {
  it('ogni segno di @haccp/ui ha il suo file, con lo stesso disegno', () => {
    expect(segni.length).toBeGreaterThanOrEqual(5);
    for (const [, nome, dati] of segni) {
      const atteso = decodeURIComponent(dati ?? '').replaceAll("'", '"');
      expect(readFileSync(join(RADICE, `segni/${nome ?? ''}.svg`), 'utf8').trim()).toBe(atteso);
      expect(stili).toContain(`--segno-${nome ?? ''}: url('./segni/${nome ?? ''}.svg');`);
    }
  });

  it('nel CSS di @haccp/ui i `data:` sono solo quei segni', () => {
    const tutti = originale.match(/url\(\s*["']?data:/g) ?? [];
    expect(tutti).toHaveLength(segni.length);
  });

  it('il CSS del CRM non ne aggiunge', () => {
    expect(stili).not.toMatch(/url\(\s*["']?data:/);
  });
});
