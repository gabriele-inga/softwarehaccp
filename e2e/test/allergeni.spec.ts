/** E2E (F-303): matrice degli allergeni dai dati demo, propagati dai semilavorati. */
import { datiDemo, expect, test } from './fixture.js';

test('Allergeni: matrice delle ricette e dati incompleti', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Matrice degli allergeni' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Matrice degli allergeni' }),
  ).toBeVisible();
  // Dati demo: l'impasto ha la farina (glutine, tracce di soia); la pizza lo eredita, ma il
  // sugo ha materie prime senza scheda: dati incompleti.
  await expect(
    page.getByLabel('Impasto per pizza (demo), Cereali contenenti glutine: contiene'),
  ).toHaveText('X');
  await expect(page.getByLabel('Impasto per pizza (demo), Soia: può contenere tracce')).toHaveText(
    'T',
  );
  await expect(page.getByText('Pizza margherita (demo) (dati incompleti)')).toBeVisible();
  await expect(page.getByLabel('Pizza margherita (demo), Latte: contiene')).toHaveText('X');
  await page.getByLabel('Mostra').selectOption({ label: 'Solo semilavorati' });
  await expect(page.getByText('Pizza margherita (demo) (dati incompleti)')).toHaveCount(0);
});
