/** E2E (F-322): scheda prodotto della pizza demo dalla pagina delle ricette. */
import { datiDemo, expect, test } from './fixture.js';

test('Scheda prodotto: dati calcolati, testi demo e salvataggio', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Scheda prodotto' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Scheda prodotto: Pizza margherita (demo)' }),
  ).toBeVisible();
  await expect(page.getByText(/Cereali contenenti glutine/).first()).toBeVisible();
  await expect(page.getByLabel('Trasformazione')).toHaveValue('Cottura in forno a legna (demo)');
  await page.getByLabel('Criteri microbiologici o chimici applicabili').fill('Nessuno indicato');
  await page.getByRole('button', { name: 'Salva la scheda' }).click();
  await expect(page.getByText('Scheda salvata.')).toBeVisible();
});
