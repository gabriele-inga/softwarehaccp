/** E2E (F-130, F-236): il profilo mostra l'account; nulla da attivare per la verifica via email. */
import { expect, sezioneProfilo, test } from './fixture.js';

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

test('F-264: nome e password si cambiano dal profilo restando collegati', async ({
  page,
  dati,
}) => {
  const u = await dati.utente();
  const tenantId = await dati.azienda([{ utente: u, ruolo: 'admin' }]);
  const nuova = 'una-nuova-password-2';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${tenantId}`);

  await page.goto(`/t/${tenantId}/altro?finestra=profilo`);
  let profilo = await sezioneProfilo(page, 'Nome e cognome');
  await profilo.getByLabel('Nome', { exact: true }).fill('Anna Maria');
  await profilo.getByLabel('Cognome (facoltativo)').fill('Verdi');
  await profilo.getByRole('button', { name: 'Salva il nome' }).click();
  await expect(profilo.getByText('Nome salvato.')).toBeVisible();
  await expect(
    profilo.getByRole('region', { name: 'Il tuo account' }).getByText('Anna Maria Verdi'),
  ).toBeVisible();

  profilo = await sezioneProfilo(page, 'Password e accesso');
  await profilo.getByLabel('Password attuale').fill(u.password);
  await profilo.getByLabel('Nuova password', { exact: true }).fill(nuova);
  await profilo.getByLabel('Ripeti la nuova password').fill(nuova);
  await profilo.getByRole('button', { name: 'Cambia la password' }).click();
  await expect(profilo.getByText(/^Password cambiata\./)).toBeVisible();

  // La sessione di chi l'ha cambiata resta aperta; al prossimo accesso vale quella nuova.
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Profilo e sicurezza' })).toBeVisible();
  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(nuova);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${tenantId}`);
});
