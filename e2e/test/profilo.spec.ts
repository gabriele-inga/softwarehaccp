/** E2E (F-130, F-236): il profilo mostra l'account; nulla da attivare per la verifica via email. */
import { expect, test } from './fixture.js';

test('Profilo e sicurezza: dati dell’account, nessuna app di autenticazione', async ({
  page,
  dati,
}) => {
  const u = await dati.utente();
  const tenantId = await dati.azienda([{ utente: u, ruolo: 'admin' }]);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${tenantId}`);

  await page.goto(`/t/${tenantId}/altro`);
  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('link', { name: 'Profilo e sicurezza' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Profilo e sicurezza' })).toBeVisible();
  await expect(page.getByText(u.email)).toBeVisible();
  await expect(page.getByText(/codici di backup|app di autenticazione/i)).toHaveCount(0);
});
