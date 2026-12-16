/**
 * E2E (F-224): la Responsabile apre la gestione dei rifiuti dalla pagina «Altro» e vede i
 * contenitori demo; senza la gestione dei registri non li modifica (creazione e modifica sono
 * provate nei test dell'api e della pagina).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Rifiuti: contenitori demo in sola lettura per la Responsabile', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Gestione rifiuti' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Gestione rifiuti' })).toBeVisible();
  await expect(page.getByText('Bidone organico (demo) · Cucina')).toBeVisible();
  // F-270: tabella su desktop, righe sul telefono.
  await expect(page.getByText(/Oli di frittura esausti/).first()).toBeVisible();
  const carta = page
    .getByRole('main')
    .locator('tr, li')
    .filter({ hasText: 'Carta e cartone (demo)' });
  await expect(carta.getByText('Frequenza da impostare')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nuovo contenitore' })).toHaveCount(0);
});
