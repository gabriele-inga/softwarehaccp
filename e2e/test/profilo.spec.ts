/** E2E (F-130): dal profilo nuovi codici di backup; i nuovi valgono per l'accesso. */
import { codiceTotp, expect, test } from './fixture.js';

test('Profilo: nuovi codici di backup della verifica in due passaggi', async ({ page, dati }) => {
  const u = await dati.utente();
  const tenantId = await dati.azienda([{ utente: u, ruolo: 'admin' }]);
  const { segreto, codiciBackup: vecchi } = await dati.attivaDueFattoriConCodici(u);
  const entra = async (codice: string) => {
    await page.goto('/accedi');
    await page.getByLabel('Email').fill(u.email);
    await page.getByLabel('Password').fill(u.password);
    await page.getByRole('button', { name: 'Accedi' }).click();
    await page.getByLabel('Codice').fill(codice);
    await page.getByRole('button', { name: 'Verifica' }).click();
    await expect(page).toHaveURL(`/t/${tenantId}`);
  };
  // Il codice dell'attivazione è già usato: si usa quello dell'intervallo successivo.
  await entra(codiceTotp(segreto, Date.now() + 30_000));

  await page.goto(`/t/${tenantId}/altro`);
  await page.getByRole('link', { name: 'Profilo e sicurezza' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Profilo e sicurezza' })).toBeVisible();
  await expect(page.getByText(u.email)).toBeVisible();
  await page.getByLabel('Codice dell’app o di backup').fill(vecchi[0] ?? '');
  await page.getByRole('button', { name: 'Genera nuovi codici' }).click();
  const elenco = page.getByRole('list', { name: 'Nuovi codici di backup' });
  await expect(elenco.getByRole('listitem').first()).toBeVisible();
  const nuovo = (await elenco.getByRole('listitem').first().textContent()) ?? '';

  // Un vecchio codice di backup non vale più; uno nuovo sì.
  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Codice').fill(vecchi[1] ?? '');
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page.getByText(/Codice non valido/)).toBeVisible();
  await page.context().clearCookies();
  await entra(nuovo.trim());
});
