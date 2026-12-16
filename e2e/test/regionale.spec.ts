/**
 * E2E (F-230): la Responsabile vede in Formazione i requisiti della Regione demo e apre la pagina
 * della Regione da «Altro» in sola lettura (la gestione è provata nei test dell'api e della pagina).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Profilo regionale: requisiti in Formazione e pagina in sola lettura', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/formazione`);
  const requisiti = page.getByRole('region', { name: 'Requisiti della tua Regione' });
  await expect(requisiti.getByText('Toscana', { exact: true })).toBeVisible();
  await expect(
    requisiti.getByText('Formazione alimentaristi – livello 2 e responsabili'),
  ).toBeVisible();
  await expect(
    requisiti.getByText('Fonte: DGR Toscana n. 540 del 06/05/2024, Allegato A, par. 3.7'),
  ).toBeVisible();

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Regione e adempimenti regionali' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Regione e adempimenti regionali' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nuovo requisito o adempimento' })).toHaveCount(0);
});
