/**
 * E2E (F-220): la Responsabile apre «Igiene del personale e disponibilità» da «Altro», vede la
 * propria disponibilità e l'addetto demo non disponibile, senza modificare nulla (le azioni sono
 * provate nei test dell'api e della pagina).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Igiene del personale: disponibilità in sola lettura', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Igiene del personale e disponibilità' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Igiene del personale e disponibilità' }),
  ).toBeVisible();
  await expect(page.getByText('Puoi manipolare alimenti.')).toBeVisible();
  const personale = page.getByRole('region', { name: 'Personale' });
  await expect(
    personale.getByText(/Non disponibile dal .* · Ferita o lesione non protetta/),
  ).toBeVisible();
  await expect(
    personale.getByRole('button', { name: 'Segna Ahmed Karim non disponibile' }),
  ).toBeVisible();
});
