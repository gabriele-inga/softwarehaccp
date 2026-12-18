/**
 * E2E (F-283): «Esporta» e «Importa» dell'anagrafica delle materie prime. Si scarica il CSV dei dati
 * demo e lo si ricarica così com'è: l'anteprima riconosce tutte le materie prime come già
 * presenti, senza errori. Qui non si conferma (altre prove usano le materie prime demo); la
 * scrittura è coperta dalle prove dell'api e, per il flusso completo, da `csv-clienti.spec.ts`.
 */
import { readFile } from 'node:fs/promises';
import { datiDemo, expect, test } from './fixture.js';

test('CSV materie prime: il file esportato si ricarica senza errori', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/materie-prime`);
  await expect(
    page.getByTestId('materia-prima').filter({ hasText: 'Mozzarella (demo)' }),
  ).toBeVisible();
  const barra = page.getByRole('group', { name: 'Strumenti dell’elenco' });
  const azioni = async () => {
    if (info.project.name === 'mobile')
      await barra.getByRole('button', { name: 'Altre azioni' }).click();
  };
  await azioni();
  await page.getByRole('button', { name: 'Esporta', exact: true }).click();
  const finestra = page.getByRole('dialog', { name: 'Materie prime (CSV)' });
  const scarico = page.waitForEvent('download');
  await finestra.getByRole('button', { name: 'Scarica' }).click();
  const file = await (await scarico).path();
  const testo = await readFile(file, 'utf8');
  await finestra.getByRole('button', { name: 'Chiudi' }).click();
  expect(testo).toContain('Nome;Categoria;Unità;Fornitori;Durata in giorni;Attiva');
  expect(testo).toContain('Mozzarella (demo)');

  await azioni();
  await page.getByRole('button', { name: 'Importa', exact: true }).click();
  const pannello = page.getByRole('dialog', { name: 'Importa le materie prime' });
  await pannello.getByLabel('File CSV').setInputFiles(file);
  await pannello.getByRole('button', { name: 'Controlla il file' }).click();
  await expect(
    pannello.getByText(/Nessun errore: 0 nuove, 0 da aggiornare, \d+ da saltare/),
  ).toBeVisible();
  await expect(pannello.getByRole('button', { name: 'Importa', exact: true })).toBeVisible();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
