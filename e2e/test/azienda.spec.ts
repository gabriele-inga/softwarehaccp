/** E2E (F-017): un nuovo utente crea la sua azienda e, da Amministratore, deve attivare la 2FA. */
import { expect, test } from './fixture.js';

test('nuovo utente: crea l’azienda, poi attivazione obbligatoria della 2FA', async ({
  page,
  dati,
}) => {
  const u = await dati.utente();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Crea la tua azienda' })).toBeVisible();
  await page.getByLabel('Ragione sociale').fill('Trattoria E2E');
  await page.getByLabel(/Partita IVA/).fill('01234567897');
  await page.getByRole('button', { name: 'Crea l’azienda' }).click();

  // Chi crea l'azienda ne è Amministratore: prima di tutto deve attivare la 2FA.
  await expect(page).toHaveURL('/due-fattori');
  await expect(page.getByText(/è obbligatoria/)).toBeVisible();
});
