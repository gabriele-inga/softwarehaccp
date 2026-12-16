/**
 * E2E (F-049): storico dei registri con i dati demo, filtro "fuori limite", dettaglio con la
 * catena delle versioni e correzione con motivo (F-031).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Registri: storico, filtro, dettaglio e correzione', async ({ page }, info) => {
  const demo = datiDemo();
  // Punti diversi per progetto (girano in parallelo) e da quelli dove gli altri test registrano
  // una finestra aperta: qui si corregge l'ultima registrazione, entro la finestra di ESEMPIO.
  const punto = info.project.name === 'mobile' ? 'Cella verdure' : 'Frigo latticini';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  // Storico: i dati demo dei giorni scorsi, filtro fuori limite.
  await page.getByRole('link', { name: 'Registri' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Registri' })).toBeVisible();
  const voci = page.getByRole('link', { name: /^Apri / }).filter({ visible: true });
  await expect(voci.first()).toBeVisible();
  expect(await voci.count()).toBeGreaterThan(5);
  // F-270: sul telefono i filtri stanno nel pannellino «Filtri» della barra.
  const telefono = info.project.name === 'mobile';
  if (telefono) await page.getByRole('button', { name: 'Filtri' }).click();
  await page.getByLabel('Esito').selectOption('non_conforme');
  if (telefono) await page.keyboard.press('Escape');
  await expect(
    page
      .getByRole('link', { name: /^Apri Frigo carni/ })
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  if (telefono) await page.getByRole('button', { name: /^Filtri/ }).click();
  await page.getByLabel('Esito').selectOption('');
  if (telefono) await page.keyboard.press('Escape');

  // Dettaglio dell'ultima registrazione del punto e correzione.
  await page
    .getByRole('link', { name: new RegExp(`^Apri ${punto}`) })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: punto })).toBeVisible();
  await expect(page.getByText('Versione 1 · in vigore')).toBeVisible();
  await page.getByRole('button', { name: 'Correggi' }).click();
  await page.getByRole('button', { name: 'Cancella' }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByLabel('Motivo della correzione (obbligatorio)').fill('Letto il valore sbagliato');
  await page.getByRole('button', { name: 'Salva la correzione' }).click();
  await expect(page.getByText(/Correzione salvata/)).toBeVisible();
  await expect(page.getByText('Versione 2 · in vigore')).toBeVisible();
  await expect(page.getByText('Versione 1 · sostituita')).toBeVisible();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
