/**
 * Prova di velocità dell'elenco con 2.000 aziende (piano delle prove, §3.2). È pesante e resta
 * fuori da `pnpm e2e`: si lancia da sola, con un processo.
 *   HACCP_OFFSET_PORTE=50 pnpm --filter @haccp/e2e exec playwright test -c crm/volume
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import base from '../../playwright.config.js';

const server = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;
if (!server) throw new Error('webServer mancante in e2e/playwright.config.ts');

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: '*.prova.ts',
  outputDir: '../../test-results/crm-volume',
  // Una prova alla volta: si misura il CRM, non il PC sotto carico.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  projects: base.projects
    ?.filter((p) => p.name?.startsWith('crm-'))
    .map((p) => ({ ...p, testDir: '.' })),
  webServer: {
    ...server,
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    env: { HACCP_CRM_VOLUME: '2000' },
    // Creare 2.000 aziende e circa 350.000 righe di registro: uno o due minuti previsti.
    timeout: 300_000,
  },
});
