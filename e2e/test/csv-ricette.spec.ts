/** E2E (F-312): export CSV delle ricette demo e reimport in anteprima (nulla da creare). */
import { readFile } from 'node:fs/promises';
import { datiDemo, expect, test } from './fixture.js';

test('CSV ricette: scarica e ricontrolla il file esportato', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  const scarico = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Scarica le ricette in CSV' }).click();
  const file = await (await scarico).path();
  const testo = await readFile(file, 'utf8');
  expect(testo).toContain('Pizza margherita (demo);prodotto');
  await page.getByLabel('File CSV').setInputFiles(file);
  await page.getByRole('button', { name: 'Controlla il file' }).click();
  await expect(page.getByText(/righe pronte da importare/)).toBeVisible();
  await expect(page.getByText(/già presente: sarà saltata/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importa' })).toBeVisible();
});
