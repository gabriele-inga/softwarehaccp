/** E2E (F-017): un nuovo utente crea la sua azienda e ci entra subito (F-235: niente 2FA). */
import { expect, test } from './fixture.js';

test('nuovo utente: crea l’azienda e ci entra da Amministratore', async ({ page, dati }) => {
  const u = await dati.utente();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Crea la tua azienda' })).toBeVisible();
  await page.getByLabel('Ragione sociale').fill('Trattoria E2E');
  await page.getByLabel(/Partita IVA/).fill('01234567897');
  await page.getByRole('button', { name: 'Crea l’azienda' }).click();

  // Chi crea l'azienda ne è Amministratore ed entra senza verifica in due passaggi (F-235).
  await expect(page).toHaveURL(/\/t\/[0-9a-f-]{36}/);
  await expect(page).not.toHaveURL('/due-fattori');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
