/**
 * Il CRM in Firefox (F-355): accesso, elenco, esportazione, scheda, e del tempo reale ciò che
 * dipende dal browser (focus, scorrimento, scheda nascosta). Solo a misura di computer: Playwright
 * non imita il telefono in Firefox. Fuori da `pnpm e2e`: vuole un browser in più e un avvio suo.
 *   HACCP_OFFSET_PORTE=50 pnpm --filter @haccp/e2e exec playwright test -c crm/firefox
 */
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import base from '../../playwright.config.js';

const server = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;
if (!server) throw new Error('webServer mancante in e2e/playwright.config.ts');
const computer = base.projects?.find((p) => p.name === 'crm-desktop');
if (!computer) throw new Error('crm-desktop mancante in e2e/playwright.config.ts');

const use = { ...computer.use, ...devices['Desktop Firefox'] };

export default defineConfig({
  ...base,
  testDir: '..',
  outputDir: '../../test-results/crm-firefox',
  workers: 1,
  retries: 0,
  // I nomi finiscono in «desktop»: da lì le prove capiscono la misura.
  projects: [
    {
      // Non cambiano dati di altri: da sole possono girare con `--workers=2`.
      name: 'firefox-pagine-desktop',
      testMatch: [
        'accesso.spec.ts',
        'elenco.spec.ts',
        'esportazione.spec.ts',
        'pagina-scheda.spec.ts',
      ],
      use,
    },
    {
      // Le novità valgono per tutti: una prova alla volta, mai insieme alle altre.
      name: 'firefox-insieme-desktop',
      testMatch: 'ricalcolo/tempo-reale.prova.ts',
      grep: /Un testo a metà|Una nota in cima|A scheda nascosta/,
      fullyParallel: false,
      use,
    },
  ],
  webServer: { ...server, cwd: fileURLToPath(new URL('../../', import.meta.url)) },
});
