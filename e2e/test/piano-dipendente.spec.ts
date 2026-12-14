/**
 * E2E (F-332): il Dipendente della "Trattoria da Esempio" apre il piano HACCP e vede solo la
 * versione in vigore (la 1, approvata), non la revisione in bozza; l'URL della bozza risponde
 * «non trovato». Schede dei prodotti congelate all'approvazione.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Piano HACCP: il Dipendente vede solo la versione in vigore', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).not.toHaveURL(/\/accedi/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const risposte: { url: string; stato: number }[] = [];
  page.on('response', (r) => {
    if (/\/piani\/[^/]+(\?|$)/.test(r.url())) risposte.push({ url: r.url(), stato: r.status() });
  });
  await page.goto(`/t/${demo.tenantId}/piano`);
  await page.getByRole('link', { name: /Piano HACCP – Trattoria da Esempio/ }).click();
  await expect(page.getByText('Versione 1 · approvata').first()).toBeVisible();
  await expect(page.getByText(/Versione 2/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nuova revisione' })).toHaveCount(0);
  const riquadro = page.getByRole('region', { name: 'Descrizione dei prodotti' });
  await expect(riquadro.getByText(/come erano all’approvazione/)).toBeVisible();
  expect(risposte.every((r) => r.stato === 200)).toBe(true);
});
