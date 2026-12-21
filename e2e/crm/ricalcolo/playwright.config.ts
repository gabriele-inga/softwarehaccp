/**
 * Prove che cambiano i numeri di tutte le aziende (piano delle prove, E11, E12, poi S12). Un
 * calcolo a metà disturberebbe le altre: hanno un avvio loro e girano una alla volta.
 *   HACCP_OFFSET_PORTE=50 pnpm --filter @haccp/e2e exec playwright test -c crm/ricalcolo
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
  outputDir: '../../test-results/crm-ricalcolo',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  projects: base.projects
    ?.filter((p) => p.name?.startsWith('crm-'))
    .map((p) => ({ ...p, testDir: '.' })),
  webServer: { ...server, cwd: fileURLToPath(new URL('../../', import.meta.url)) },
});
