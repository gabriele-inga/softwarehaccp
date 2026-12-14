/** E2E (F-022): tablet condiviso abbinato con il codice, "Chi sei?" e PIN, uscita al tablet. */
import { datiDemo, expect, test } from './fixture.js';

test('Tablet condiviso: abbinamento, PIN e ritorno a "Chi sei?"', async ({ page, dati }, info) => {
  const demo = datiDemo();
  const codice = info.project.name === 'mobile' ? 'MBLE2345' : 'DSKT2345';
  await dati.dispositivoDaAbbinare(demo.tenantId, codice);
  await page.goto('/dispositivo');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Abbina questo dispositivo' }),
  ).toBeVisible();
  await page.getByLabel('Codice di abbinamento').fill(codice.toLowerCase());
  await page.getByRole('button', { name: 'Abbina il dispositivo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Chi sei?' })).toBeVisible();
  await expect(page.getByText(`Tablet ${codice}`)).toBeVisible();

  await page.getByRole('button', { name: 'Ahmed Karim' }).click();
  await page.getByLabel('PIN (4–6 cifre)').fill('1234');
  await page.getByRole('button', { name: 'Entra' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  await expect(page.getByTestId('azienda-attiva')).toContainText('Via Roma 1');

  // "Esci" sul tablet riporta a "Chi sei?" (il dispositivo resta abbinato).
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Chi sei?' })).toBeVisible();
});
