/** E2E (F-038): fornitori demo in anagrafica e scelta del fornitore al ricevimento merci. */
import { datiDemo, expect, test } from './fixture.js';

test('Fornitori: anagrafica e ricevimento merci', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Fornitori' }).click();
  await expect(page.getByText('Latteria Val di Sole (demo)')).toBeVisible();
  await page.getByLabel('Cerca per nome').fill('orto');
  await expect(page.getByText('Ortofrutta Bianchi (demo)')).toBeVisible();
  await expect(page.getByText('Latteria Val di Sole (demo)')).toBeHidden();

  // Il Dipendente registra un ricevimento scegliendo il fornitore.
  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page
    .getByRole('region', { name: /A evento/ })
    .getByRole('link', { name: 'Registra Ricevimento merci' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ricevimento merci' })).toBeVisible();
  await page.getByLabel('Fornitore').selectOption({ label: 'Carni Rossi (demo)' });
  for (const domanda of [
    'Imballo integro',
    'Etichetta presente e leggibile',
    'Documento di trasporto presente',
  ]) {
    await page.getByRole('group', { name: domanda }).getByRole('button', { name: 'Sì' }).click();
  }
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('Registrazione salvata: nei limiti.')).toBeVisible();
  await page.getByRole('link', { name: 'Vedi la registrazione' }).click();
  await expect(page.getByText('Carni Rossi (demo)').first()).toBeVisible();
});
