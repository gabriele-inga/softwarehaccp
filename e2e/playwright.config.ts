/**
 * Test E2E (F-014): progetti desktop e mobile (360×740) su Chromium. `server.ts` avvia da solo
 * PostgreSQL embedded, api e web su porte dedicate. Avvio: `pnpm e2e` dalla radice.
 */
import { defineConfig, devices } from '@playwright/test';
import { indirizzoCrm, porteCrmE2e } from '@haccp/demo/porte';
import { URL_PRONTO, URL_WEB } from './ambiente.js';

export default defineConfig({
  testDir: './test',
  // Sotto carico (desktop e mobile in parallelo sullo stesso DB) 5 s non sempre bastano.
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: URL_WEB,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    // F-270: il pannello che si chiude resta in vista 180 ms, e le prove troverebbero due volte lo
    // stesso testo. Con «meno movimento» sparisce subito (l'animazione è provata in packages/ui).
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 360, height: 740 },
      },
    },
    // ── CRM interno (docs/12-crm.md §9): stesse due misure, prove in `crm/`, indirizzo suo ──
    {
      name: 'crm-desktop',
      testDir: './crm',
      use: { ...devices['Desktop Chrome'], baseURL: indirizzoCrm(porteCrmE2e().servizio) },
    },
    {
      name: 'crm-mobile',
      testDir: './crm',
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 360, height: 740 },
        baseURL: indirizzoCrm(porteCrmE2e().servizio),
      },
    },
    // ── fine CRM interno ──
  ],
  webServer: {
    command: 'node --import tsx server.ts',
    // Pronto solo dopo il caricamento dei dati demo (non basta che risponda il web).
    url: URL_PRONTO,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
