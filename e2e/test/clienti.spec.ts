/** E2E (F-023): la consulente demo vede i suoi clienti e passa da un'azienda all'altra. */
import { datiDemo, expect, test } from './fixture.js';

test('I miei clienti: semaforo e cambio di azienda', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('rossi@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('link', { name: 'I miei clienti' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'I miei clienti (2)' })).toBeVisible();
  // F-434: si apre su «Da fare»; la tabella con le colonne è la vista «Riepilogo».
  await expect(page.getByRole('link', { name: 'Apri Zafferano Bistrot (demo)' })).toBeVisible();
  await page.getByRole('button', { name: 'Riepilogo' }).click();
  const zafferano = page.getByRole('link', { name: 'Apri Zafferano Bistrot (demo)' });
  // Su desktop i dati stanno nelle altre celle della riga, sul telefono dentro il collegamento.
  const riga =
    info.project.name === 'mobile'
      ? zafferano
      : page.getByRole('row').filter({ has: page.getByText('Zafferano Bistrot (demo)') });
  await expect(riga).toContainText('2 punti da configurare');
  await zafferano.click();
  await expect(page).not.toHaveURL(new RegExp(demo.tenantId));
  await expect(page.getByLabel('Azienda').locator('option:checked')).toHaveText(
    'Zafferano Bistrot (demo)',
  );
});
