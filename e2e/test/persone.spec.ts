/**
 * E2E (F-020): l'Amministratore invita una persona; chi riceve il link crea l'account con la
 * stessa email, accetta e entra nell'azienda con il ruolo dell'invito.
 */
import { randomBytes } from 'node:crypto';
import { datiDemo, expect, test } from './fixture.js';

test('Persone: invito dall’Amministratore', async ({ page }, info) => {
  const demo = datiDemo();
  const marco = demo.utenti.find((u) => u.email === 'marco@esempio.it');
  // Codici di backup 4 e 5 (0–3 li usano gli altri test).
  const codice = marco?.dueFattori?.codiciBackup[info.project.name === 'mobile' ? 5 : 4] ?? '';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Codice').fill(codice);
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Persone' }).click();
  await expect(
    page.getByRole('region', { name: 'Membri' }).getByText('ahmed@esempio.it'),
  ).toBeVisible();
  const email = `sara-${info.project.name}@esempio.it`;
  const modulo = page.getByRole('form', { name: 'Invita una persona' });
  await modulo.getByLabel('Email').fill(email);
  await modulo.getByLabel('Ruolo').selectOption('responsabile_haccp');
  await modulo.getByRole('button', { name: 'Invia l’invito' }).click();
  await expect(page.getByText(`Invito inviato a ${email}.`)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Inviti in attesa' }).getByText(email, { exact: true }),
  ).toBeVisible();
});

test('Persone: accettazione di un invito con un account nuovo', async ({ page, dati }, info) => {
  const demo = datiDemo();
  const email = `luca-${info.project.name}-${randomBytes(3).toString('hex')}@esempio.it`;
  const token = randomBytes(32).toString('base64url');
  await dati.invito(demo.tenantId, email, token);

  await page.goto(`/invito?token=${token}`);
  await expect(page.getByText(/ti invita con il ruolo «Dipendente»/)).toBeVisible();
  await page.getByRole('link', { name: 'Crea l’account' }).click();
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await page.getByLabel('Nome', { exact: true }).fill('Luca');
  await page.getByLabel('Password', { exact: true }).fill('una-password-lunga-e2e');
  await page.getByRole('button', { name: 'Crea account' }).click();
  await page.getByRole('button', { name: 'Accetta l’invito' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
});
