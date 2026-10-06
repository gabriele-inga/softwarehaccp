/** F-090: l'immagine Docker del worker usa la stessa versione di Playwright di `playwright-core`. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('immagine Docker del worker', () => {
  it('base mcr.microsoft.com/playwright alla versione di playwright-core', () => {
    const pacchetto = JSON.parse(
      readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'),
    ) as { dependencies: Record<string, string> };
    const dockerfile = readFileSync(
      join(import.meta.dirname, '../../../infra/docker/Dockerfile'),
      'utf8',
    );
    const versione = pacchetto.dependencies['playwright-core'];
    expect(versione).toMatch(/^\d+\.\d+\.\d+$/);
    expect(dockerfile).toContain(
      `FROM mcr.microsoft.com/playwright:v${versione ?? ''}-noble AS worker`,
    );
  });
});
