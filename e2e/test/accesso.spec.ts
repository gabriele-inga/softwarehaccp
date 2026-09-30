/** E2E di accesso (F-014): login da interfaccia su desktop e smartphone (360×740). */
import { codiceTotp, expect, test } from './fixture.js';

test('login con email e password: si entra nell’app', async ({ page, dati }, info) => {
  const u = await dati.utente();
  const tenantId = await dati.azienda([{ utente: u, ruolo: 'responsabile_haccp' }]);
  await page.goto('/accedi');
  await expect(page.getByRole('heading', { level: 1, name: 'Accedi' })).toBeVisible();
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();

  await expect(page).toHaveURL(`/t/${tenantId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Trattoria E2E' })).toBeVisible();
  // Navigazione adatta al dispositivo: barra inferiore su smartphone, laterale su desktop.
  const mobile = info.project.name === 'mobile';
  await expect(page.getByTestId(mobile ? 'barra-inferiore' : 'sidebar')).toBeVisible();
  await expect(page.getByTestId(mobile ? 'sidebar' : 'barra-inferiore')).toBeHidden();
  // Nessuno scorrimento orizzontale a 360 px.
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});

test('password errata: messaggio generico, si resta sulla pagina', async ({ page, dati }) => {
  const u = await dati.utente();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill('password-sbagliata-123');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Email o password non corretti/);
  await expect(page).toHaveURL('/accedi');
});

test('Amministratore con 2FA: serve il codice dell’app', async ({ page, dati }) => {
  const u = await dati.utente();
  const tenantId = await dati.azienda([{ utente: u, ruolo: 'admin' }]);
  const segreto = await dati.attivaDueFattori(u);

  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: 'Verifica in due passaggi' }),
  ).toBeVisible();
  // Il codice usato per l'attivazione non vale più: si usa quello dell'intervallo successivo.
  await page.getByLabel('Codice').fill(codiceTotp(segreto, Date.now() + 30_000));
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page).toHaveURL(`/t/${tenantId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Trattoria E2E' })).toBeVisible();
});
