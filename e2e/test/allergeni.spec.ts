/**
 * E2E (F-303): matrice degli allergeni dai dati demo, propagati dai semilavorati; F-320: menu
 * demo con il cartello allergeni.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Allergeni: matrice delle ricette e dati incompleti', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Matrice degli allergeni' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Matrice degli allergeni' }),
  ).toBeVisible();
  // Dati demo: l'impasto ha la farina (glutine, tracce di soia); la pizza lo eredita, ma il
  // sugo ha materie prime senza scheda: dati incompleti.
  await expect(
    page.getByLabel('Impasto per pizza (demo), Cereali contenenti glutine: contiene'),
  ).toHaveText('X');
  await expect(page.getByLabel('Impasto per pizza (demo), Soia: può contenere tracce')).toHaveText(
    'T',
  );
  const matrice = page.getByRole('table');
  await expect(matrice.getByText('Pizza margherita (demo) (dati incompleti)')).toBeVisible();
  await expect(page.getByLabel('Pizza margherita (demo), Latte: contiene')).toHaveText('X');
  // F-270: sul telefono il filtro sta nel pannellino «Filtri» della barra.
  if (info.project.name === 'mobile') await page.getByRole('button', { name: 'Filtri' }).click();
  await page
    .getByRole('combobox', { name: /^Mostra/ })
    .selectOption({ label: 'Solo semilavorati' });
  await expect(matrice.getByText('Pizza margherita (demo) (dati incompleti)')).toHaveCount(0);
});

test('Allergeni (F-320): cartello del menu demo con versione', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/allergeni`);
  // F-270: i menu sono la seconda vista della pagina; i piatti con gli allergeni nel pannello.
  await page.getByRole('button', { name: 'Menu e cartelli' }).click();
  await page.getByRole('button', { name: 'Apri il menu Carta della pizzeria (demo)' }).click();
  const carta = page.getByRole('dialog', { name: 'Carta della pizzeria (demo)' });
  await expect(carta.getByText(/Mozzarella senza lattosio su richiesta/)).toBeVisible();
  await carta.getByRole('button', { name: 'Chiudi' }).click();
  await page
    .getByRole('button', { name: 'Cartello allergeni di Carta della pizzeria (demo) (PDF)' })
    .click();
  // Senza worker negli E2E: si verifica la richiesta, che fissa la versione stampata.
  await expect(page.getByRole('status').filter({ hasText: 'PDF in preparazione…' })).toBeVisible();
  await expect(page.getByText(/^Versione \d+ stampata il/).first()).toBeVisible();
});
