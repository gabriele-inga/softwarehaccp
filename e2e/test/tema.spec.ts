/**
 * E2E (F-247): tema scuro.
 * - il tema è su <html> prima che parta l'app (script iniziale, niente lampo chiaro);
 * - dal profilo si sceglie Chiaro, Scuro o Come il sistema; la scelta resta dopo il ricaricamento;
 * - in stampa la pagina resta chiara, come i PDF.
 */
import type { Page } from '@playwright/test';
import { apriProfilo, datiDemo, expect, sezioneProfilo, test } from './fixture.js';

const SFONDO_CHIARO = 'rgb(220, 237, 248)'; // --color-sfondo, tema chiaro
const SFONDO_SCURO = 'rgb(11, 20, 34)'; // --color-sfondo, tema scuro

async function accedi(page: Page, email: string) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
}

const sfondo = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.describe('sistema scuro', () => {
  test.use({ colorScheme: 'dark' });

  test('il tema è deciso prima dell’app: niente lampo chiaro', async ({ page }) => {
    // Senza il codice dell'app (moduli JS bloccati) il tema è già sulla radice.
    await page.route(/\/(src|assets|@vite|@react-refresh|node_modules)\//, (r) => r.abort());
    await page.goto('/accedi', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'scuro');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0d1a2e');
  });

  test('Come il sistema segue il browser; la scelta nel profilo vince e resta', async ({
    page,
  }) => {
    await accedi(page, 'giulia@esempio.it');
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'scuro');
    expect(await sfondo(page)).toBe(SFONDO_SCURO);

    await apriProfilo(page, 'Aspetto');
    const scelta = page.getByRole('group', { name: 'Aspetto' });
    await expect(scelta.getByRole('radio', { name: /Come il sistema/ })).toBeChecked();
    await scelta.getByText('Chiaro', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'chiaro');
    expect(await sfondo(page)).toBe(SFONDO_CHIARO);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#275186');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'chiaro');
    await sezioneProfilo(page, 'Aspetto');
    await expect(scelta.getByRole('radio', { name: 'Chiaro' })).toBeChecked();

    // Il sistema passa al chiaro e poi torna scuro: con "Come il sistema" l'app lo segue subito.
    await scelta.getByText('Come il sistema', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'scuro');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'chiaro');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'scuro');
  });

  test('in stampa la pagina resta chiara', async ({ page }) => {
    await page.goto('/accedi');
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'scuro');
    expect(await sfondo(page)).toBe(SFONDO_SCURO);
    await page.emulateMedia({ media: 'print' });
    expect(await sfondo(page)).toBe(SFONDO_CHIARO);
  });
});

test.describe('sistema chiaro', () => {
  test.use({ colorScheme: 'light' });

  test('la scelta Scuro vale anche con il sistema chiaro', async ({ page }) => {
    await accedi(page, 'giulia@esempio.it');
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'chiaro');
    await apriProfilo(page, 'Aspetto');
    await page.getByRole('group', { name: 'Aspetto' }).getByText('Scuro', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'scuro');
    expect(await sfondo(page)).toBe(SFONDO_SCURO);
  });
});
