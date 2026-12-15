/** E2E (F-058): la Responsabile demo approva una bozza con la firma elettronica semplice. */
import { datiDemo, expect, test } from './fixture.js';

test('Documenti: approvazione di una bozza con firma', async ({ page }, info) => {
  const demo = datiDemo();
  // Una bozza per progetto: i due progetti girano sugli stessi dati demo.
  const titolo =
    info.project.name === 'mobile'
      ? 'Piano di formazione del personale'
      : 'Manuale di autocontrollo';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Documenti', exact: true }).first().click();
  // F-263: l'elenco si apre dalla card del tipo.
  await page.getByRole('link', { name: /^Tutti i documenti/ }).click();
  await page.getByRole('link', { name: `Apri ${titolo}` }).click();
  await expect(page.getByText('Versione 1 · in attesa di approvazione')).toBeVisible();
  await page.getByRole('button', { name: 'Approva' }).click();
  await expect(page.getByText(/Approvi la versione 1 di/)).toBeVisible();
  await page.getByLabel(/Confermo di aver verificato/).check();
  await page.getByLabel('La tua password').fill(demo.password);
  await page.getByRole('button', { name: 'Firma', exact: true }).click();
  await expect(page.getByText('Versione 1 · in vigore')).toBeVisible();
  await expect(page.getByText(/^Approvata da Giulia/)).toBeVisible();
});
