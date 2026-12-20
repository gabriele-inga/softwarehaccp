/**
 * Prove del sito nel browser, sulla versione compilata.
 *
 *   npm run build
 *   npx playwright install chromium firefox webkit   (solo la prima volta; nel cloud aggiungi --with-deps)
 *   npm run test:sito
 *
 * Un solo browser: npm run test:sito -- --project=chromium
 * Le email vanno a un server finto: non parte niente di vero.
 */
import { defineConfig, devices } from '@playwright/test';
import { PORTA_SITO, PORTA_SMTP, PORTA_SPENTO, SITO, SITO_SPENTO } from './sito/indirizzi';

const ambiente = {
  HOST: '127.0.0.1',
  SMTP_SICUREZZA: 'nessuna',
  SMTP_PORTA: String(PORTA_SMTP),
  SMTP_UTENTE: '',
  SMTP_PASSWORD: '',
  EMAIL_MITTENTE: 'sito@esempio.it',
  EMAIL_DESTINATARIO: 'demo@esempio.it',
  EMAIL_CONTATTO: 'aiuto@esempio.it',
  ORIGINI_CONSENTITE: '',
  // Ogni prova finge un indirizzo di rete diverso, così non scatta il limite di invii.
  PROXY_FIDATI: '1',
  // I tre browser insieme superano le 30 conferme all'ora: il tetto si prova in tests/api.
  CONFERME_ORA: '1000',
};

const server = { command: 'npm start', cwd: '..', reuseExistingServer: false, timeout: 30_000 };

export default defineConfig({
  testDir: './sito',
  outputDir: '../test-results',
  globalSetup: './sito/posta-finta.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['./sito/riepilogo.ts']],
  use: { baseURL: SITO, locale: 'it-IT', actionTimeout: 8_000, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    { ...server, url: SITO, env: { ...ambiente, PORT: String(PORTA_SITO), SMTP_HOST: '127.0.0.1' } },
    // Lo stesso sito con il servizio email non configurato.
    { ...server, url: SITO_SPENTO, env: { ...ambiente, PORT: String(PORTA_SPENTO), SMTP_HOST: '' } },
  ],
});
