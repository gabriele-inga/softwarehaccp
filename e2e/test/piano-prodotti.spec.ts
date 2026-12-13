/**
 * E2E (F-330): nella pagina del piano HACCP della "Trattoria da Esempio" la versione in bozza
 * riporta la descrizione dei prodotti finiti, con le schede attuali delle ricette demo.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Piano HACCP: descrizione dei prodotti dalle schede delle ricette', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).not.toHaveURL(/\/accedi/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto(`/t/${demo.tenantId}/piano`);
  await page.getByRole('link', { name: /Piano HACCP – Trattoria da Esempio/ }).click();
  const riquadro = page.getByRole('region', { name: 'Descrizione dei prodotti' });
  await expect(riquadro).toBeVisible();
  await expect(
    riquadro.getByText(/Schede dei prodotti finiti dalle ricette, aggiornate/),
  ).toBeVisible();
  await expect(riquadro.getByText('Pizza margherita (demo)')).toBeVisible();
  await expect(
    riquadro.getByRole('link', { name: 'Apri le ricette e le schede prodotto' }),
  ).toBeVisible();
});
