/** E2E (F-315): le preparazioni propongono le materie prime dalla composizione della ricetta. */
import { datiDemo, expect, test } from './fixture.js';

test('Preparazioni: righe e lotti proposti dalla composizione della ricetta', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/preparazioni`);
  // F-270: il modulo si apre nel pannello laterale.
  await page.getByRole('button', { name: 'Nuova preparazione' }).click();
  // Dati demo: i ravioli sono composti da ricotta e mozzarella (demo/dati/etichette-interne.ts).
  await page
    .getByLabel('Ricetta (facoltativa)')
    .selectOption({ label: 'Ravioli ricotta e mozzarella (demo)' });
  await expect(page.getByLabel('Ingrediente 2')).toBeVisible();
  await expect(page.getByLabel('Ingrediente 3')).toHaveCount(0);
  // La prima riga propone solo i lotti di ricotta, la seconda solo quelli di mozzarella.
  const prima = page.getByLabel('Ingrediente 1').locator('option', { hasText: 'lotto' });
  await expect(prima.filter({ hasText: /^Ricotta/ }).first()).toBeAttached();
  await expect(prima.filter({ hasText: /^Mozzarella/ })).toHaveCount(0);
  const seconda = page.getByLabel('Ingrediente 2').locator('option', { hasText: 'lotto' });
  await expect(seconda.filter({ hasText: /^Mozzarella/ }).first()).toBeAttached();
  await expect(seconda.filter({ hasText: /^Ricotta/ })).toHaveCount(0);
});
