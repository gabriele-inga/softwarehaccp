/** E2E (F-019): addetti demo e Responsabile HACCP in carica. */
import { datiDemo, expect, test } from './fixture.js';

test('Addetti: personale demo e Responsabile HACCP', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Addetti e Responsabile HACCP' }).click();
  await expect(page.getByText('Sara Neri')).toBeVisible();
  await expect(page.getByText(/account di Ahmed/)).toBeVisible();
  const responsabile = page.getByRole('region', { name: 'Responsabile HACCP' });
  await expect(responsabile.getByText('Giulia Verdi')).toBeVisible();
  await expect(responsabile.getByText('Tutta l’azienda')).toBeVisible();
  await expect(responsabile.getByText('in carica dal 01/01/2026')).toBeVisible();
});
