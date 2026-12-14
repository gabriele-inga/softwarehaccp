/**
 * E2E (F-236): l'Amministratore sceglie i ruoli che ricevono il codice via email; chi ha quel
 * ruolo entra solo con email, password e codice. Desktop e smartphone (360×740).
 */
import { expect, test, type UtenteE2E } from './fixture.js';
import type { Page } from '@playwright/test';

async function password(page: Page, u: UtenteE2E) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
}

test('verifica in due passaggi con codice via email scelta dall’Amministratore', async ({
  page,
  dati,
}) => {
  const admin = await dati.utente('Marta');
  const responsabile = await dati.utente('Luca');
  const tenantId = await dati.azienda([
    { utente: admin, ruolo: 'admin' },
    { utente: responsabile, ruolo: 'responsabile_haccp' },
  ]);

  // Di default nessun ruolo riceve il codice: l'Amministratore entra con la password.
  await password(page, admin);
  await expect(page).toHaveURL(`/t/${tenantId}`);
  await page.goto(`/t/${tenantId}/impostazioni/azienda`);
  const sezione = page.getByRole('region', { name: 'Verifica in due passaggi' });
  await expect(sezione).toContainText('nessun ruolo riceve il codice');
  await sezione.getByRole('checkbox', { name: 'Responsabile HACCP' }).check();
  await sezione.getByRole('button', { name: 'Salva la scelta' }).click();
  await expect(sezione.getByText(/Scelta salvata/)).toBeVisible();
  await page.context().clearCookies();

  // Il Responsabile HACCP ora riceve il codice dopo la password.
  await password(page, responsabile);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Verifica in due passaggi' }),
  ).toBeVisible();
  await expect(
    page.getByText('Inserisci il codice che ti abbiamo inviato via email'),
  ).toBeVisible();
  const campo = page.getByLabel('Codice di 6 cifre');
  await expect(campo).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(campo).toHaveAttribute('inputmode', 'numeric');
  // Mezzo accesso: senza codice le pagine dell'azienda non si aprono.
  expect((await page.request.get('/api/v1/me')).status()).toBe(401);

  const codice = await dati.ultimoCodiceEmail(responsabile.id);
  await campo.fill(codice === '000000' ? '111111' : '000000');
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page.getByRole('alert')).toContainText('Codice non valido');

  await campo.fill(codice);
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page).toHaveURL(`/t/${tenantId}`);
  await expect(page.getByTestId('azienda-attiva')).toContainText('Trattoria E2E');
  // Nessuno scorrimento orizzontale (anche a 360 px).
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});

test('i ruoli non scelti entrano con la sola password', async ({ page, dati }) => {
  const dipendente = await dati.utente('Gino');
  const tenantId = await dati.azienda([{ utente: dipendente, ruolo: 'dipendente' }]);
  await dati.verificaEmail(tenantId, ['admin', 'consulente']);
  await password(page, dipendente);
  await expect(page).toHaveURL(`/t/${tenantId}`);
});
