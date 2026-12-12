/** E2E (F-304): etichetta del prodotto demo con allergeni evidenziati, mancanze e lotto. */
import { datiDemo, expect, test } from './fixture.js';

test('Etichetta: anteprima del prodotto demo e lotto di stampa', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('link', { name: 'Etichetta del prodotto' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Etichetta di Pizza margherita (demo)' }),
  ).toBeVisible();
  // Dati demo: denominazione e durata compilate dall'operatore (valori di fantasia).
  await expect(page.getByLabel('Denominazione dell’alimento')).toHaveValue('Pizza margherita');
  const anteprima = page.getByRole('region', { name: 'Anteprima' });
  // Mozzarella: il nome non richiama il latte, si aggiunge la denominazione in grassetto.
  await expect(anteprima.locator('strong', { hasText: 'latte' })).toBeVisible();
  await expect(anteprima.getByText(/Da consumare entro il \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  // Il sugo ha materie prime senza scheda: allergeni e nutrizione da completare.
  await expect(anteprima.getByText(/allergeni non indicati/)).toBeVisible();
  await page.getByLabel('Lotto').fill('PZ-1');
  await expect(anteprima.getByText('L PZ-1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Scarica l’etichetta in PDF' })).toBeVisible();
});
