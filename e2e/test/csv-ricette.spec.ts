/** E2E (F-312): export CSV delle ricette demo e reimport in anteprima (nulla da creare). */
import { readFile } from 'node:fs/promises';
import { datiDemo, expect, test } from './fixture.js';

test('CSV ricette: scarica e ricontrolla il file esportato', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  // F-270: le azioni sono nella barra strumenti; sul telefono nel menu «Altre azioni».
  const azioni = async () => {
    if (info.project.name === 'mobile')
      await page
        .getByRole('group', { name: 'Strumenti dell’elenco' })
        .getByRole('button', { name: 'Altre azioni' })
        .click();
  };
  await azioni();
  // F-237: il CSV si apre nel visualizzatore; "Scarica" lo scarica per modificarlo.
  await page.getByRole('button', { name: 'Esporta', exact: true }).click();
  const finestra = page.getByRole('dialog', { name: 'Ricette (CSV)' });
  const scarico = page.waitForEvent('download');
  await finestra.getByRole('button', { name: 'Scarica' }).click();
  const file = await (await scarico).path();
  const testo = await readFile(file, 'utf8');
  await finestra.getByRole('button', { name: 'Chiudi' }).click();
  expect(testo).toContain('Pizza margherita (demo);prodotto');
  await azioni();
  await page.getByRole('button', { name: 'Importa', exact: true }).click();
  await page.getByLabel('File CSV').setInputFiles(file);
  await page.getByRole('button', { name: 'Controlla il file' }).click();
  await expect(page.getByText(/righe pronte da importare/)).toBeVisible();
  await expect(page.getByText(/già presente: sarà saltata/).first()).toBeVisible();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Importa', exact: true }),
  ).toBeVisible();
});
