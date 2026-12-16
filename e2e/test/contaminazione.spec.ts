/** E2E (F-321, F-323): matrice della contaminazione crociata della sede demo e nuova coppia. */
import { datiDemo, expect, test } from './fixture.js';

test('Contaminazione crociata: elenco demo, pulizia richiesta, nuova coppia', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Contaminazione crociata' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Contaminazione crociata' }),
  ).toBeVisible();
  await expect(page.getByText('Farina → Piatti senza glutine', { exact: true })).toBeVisible();
  // F-323: prodotto di pulizia collegato nei dati demo, con dosaggio dalla sua scheda.
  await expect(page.getByText(/Prodotto: Sanificante \(demo\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Nuova coppia' }).click();
  await page.getByLabel('Sorgente').fill('Frutta secca');
  await page.getByLabel('Destinazione').fill('Dolci senza frutta a guscio');
  await page.getByLabel('Tipo', { exact: true }).selectOption({ label: 'Allergene → altro' });
  await page.getByLabel('Frutta a guscio', { exact: true }).check();
  await page.getByLabel('Separazione spaziale').check();
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('alert')).toContainText('residui visibili');
  await page.getByLabel('Contenitori dedicati').check();
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByText('Frutta secca → Dolci senza frutta a guscio', { exact: true }),
  ).toBeVisible();
});
