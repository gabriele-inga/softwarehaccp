/**
 * E2E (F-200): la shell del design system su desktop e mobile 360×740.
 * - struttura: sidebar (desktop) o barra inferiore (mobile), voce attiva marcata con aria-current;
 * - screenshot delle pagine chiave per il confronto prima/dopo, solo se `HACCP_SCREENSHOT_DIR`
 *   è impostata (es. `docs/design/f-200/dopo`): niente confronto pixel automatico.
 * F-247: le stesse pagine anche nel tema scuro (file `<progetto>-scuro-<pagina>.png`).
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

const CARTELLA = process.env.HACCP_SCREENSHOT_DIR;

async function accedi(page: Page, email: string) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
}

async function scatta(page: Page, progetto: string, nome: string) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  if (!CARTELLA) return;
  const dir = resolve(import.meta.dirname, '..', '..', CARTELLA);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${progetto}-${nome}.png`), fullPage: true });
}

for (const schema of ['light', 'dark'] as const) {
  test.describe(`schema ${schema}`, () => {
    test.use({ colorScheme: schema });

    test('Shell del design system e screenshot delle pagine chiave', async ({ page }, info) => {
      test.setTimeout(120_000);
      const progetto = schema === 'dark' ? `${info.project.name}-scuro` : info.project.name;
      const t = `/t/${datiDemo().tenantId}`;

      await page.goto('/accedi');
      await scatta(page, progetto, 'accedi');

      await accedi(page, 'giulia@esempio.it');
      await scatta(page, progetto, 'oggi');

      const navigazione = page.getByTestId(
        info.project.name === 'mobile' ? 'barra-inferiore' : 'sidebar',
      );
      const altra = page.getByTestId(
        info.project.name === 'mobile' ? 'sidebar' : 'barra-inferiore',
      );
      await expect(navigazione).toBeVisible();
      await expect(altra).toBeHidden();
      await expect(navigazione.locator('a[aria-current="page"]')).toHaveCount(1);

      for (const [percorso, nome] of [
        ['/registri', 'registri'],
        ['/nc', 'nc'],
        ['/documenti', 'documenti'],
        ['/lotti', 'lotti'],
      ] as const) {
        await page.goto(`${t}${percorso}`);
        await scatta(page, progetto, nome);
      }

      await page.goto(`${t}/nc`);
      await page.getByRole('link', { name: /Guarnizione del frigo latticini/ }).click();
      await scatta(page, progetto, 'nc-dettaglio');

      await page.context().clearCookies();
      await accedi(page, 'ahmed@esempio.it');
      await page
        .getByRole('region', { name: /A evento/ })
        .getByRole('link', { name: 'Registra Ricevimento merci' })
        .click();
      await scatta(page, progetto, 'compila');
    });
  });
}
