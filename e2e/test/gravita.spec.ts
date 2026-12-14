/** E2E (F-050): la Responsabile HACCP vede e può modificare le gravità delle NC dei dati demo. */
import { datiDemo, expect, test } from './fixture.js';

test('Gravità delle NC dai dati demo', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Gravità delle non conformità' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Gravità delle non conformità' }),
  ).toBeVisible();
  await expect(page.getByLabel('Nome della gravità 1')).toHaveValue('Minore');
  await expect(page.getByLabel('Nome della gravità 2')).toHaveValue('Maggiore');
  await expect(page.getByRole('button', { name: 'Salva le gravità' })).toBeEnabled();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
