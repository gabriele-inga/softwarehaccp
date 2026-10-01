/** E2E (F-023): la consulente demo vede i suoi clienti e passa da un'azienda all'altra. */
import { datiDemo, expect, test } from './fixture.js';

test('I miei clienti: semaforo e cambio di azienda', async ({ page }, info) => {
  const demo = datiDemo();
  const rossi = demo.utenti.find((u) => u.email === 'rossi@esempio.it');
  // Codici di backup 2 e 3 di Anna Rossi (0 e 1 li usano i test di accesso demo).
  const codice = rossi?.dueFattori?.codiciBackup[info.project.name === 'mobile' ? 3 : 2] ?? '';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('rossi@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Codice').fill(codice);
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'I miei clienti' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'I miei clienti (2)' })).toBeVisible();
  const zafferano = page.getByRole('link', { name: 'Apri Zafferano Bistrot (demo)' });
  await expect(zafferano).toContainText('2 punti da configurare');
  await zafferano.click();
  await expect(page).not.toHaveURL(new RegExp(demo.tenantId));
  await expect(page.getByLabel('Azienda').locator('option:checked')).toHaveText(
    'Zafferano Bistrot (demo)',
  );
});
