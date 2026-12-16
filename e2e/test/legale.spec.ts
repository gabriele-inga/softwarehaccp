/**
 * E2E (F-083): privacy e termini aperti senza accesso e dalla registrazione; avviso dei soli cookie
 * tecnici che, chiuso, non ricompare. F-270: per chi è dentro stanno solo nelle Impostazioni.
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
  await expect(page.getByRole('button', { name: 'Accedi' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Termini di servizio' })).toHaveCount(0);

  // Dalla registrazione si aprono in un'altra scheda: ciò che si è già scritto resta.
  await page.goto('/registrati');
  await page.getByLabel('Nome', { exact: true }).fill('Anna');
  await expect(page.getByText('Prima di continuare leggi:')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Informativa privacy' })).toHaveCount(1);
  const [scheda] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Termini di servizio' }).click(),
  ]);
  await expect(
    scheda.getByRole('heading', { level: 1, name: 'Termini di servizio' }),
  ).toBeVisible();
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Anna');
});
