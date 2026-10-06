/**
 * E2E (F-083): privacy e termini aperti senza accesso, raggiungibili dal piè di pagina e dalla
 * registrazione; avviso dei soli cookie tecnici che, chiuso, non ricompare.
 */
import { expect, test } from './fixture.js';

test('Pagine informative: privacy, termini e avviso dei cookie', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Informativa privacy' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('DA VALIDARE CON UN LEGALE');
  await expect(page.getByText('Sub-responsabili del trattamento')).toBeVisible();
  const avviso = page.getByRole('region', { name: 'Cookie e memoria del dispositivo' });
  await expect(avviso).toBeVisible();
  await avviso.getByRole('button', { name: 'Ho capito' }).click();
  await expect(avviso).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Informativa privacy' })).toBeVisible();
  await expect(avviso).toBeHidden();

  await page.goto('/accedi');
  await page.getByRole('link', { name: 'Termini di servizio' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Termini di servizio' })).toBeVisible();
  await page.goto('/registrati');
  await expect(page.getByText('Prima di continuare leggi:')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Informativa privacy' })).toHaveCount(1);
});
