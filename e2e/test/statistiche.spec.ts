/**
 * E2E (F-208): statistiche della "Trattoria da Esempio" sugli ultimi 30 giorni, dai dati demo:
 * lotti di ravioli prodotti, consumi di mozzarella e ricotta con il valore (costi di F-207),
 * spedizione alla Gastronomia Rossi. CSV e stampa visibili.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Statistiche: produzione, consumi con valore, clienti', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Statistiche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Statistiche' })).toBeVisible();

  const tabella = page.getByRole('table');
  await expect(
    tabella.getByRole('cell', { name: 'Ravioli ricotta e mozzarella (demo)' }).first(),
  ).toBeVisible();
  await expect(tabella.getByRole('cell', { name: 'Totale' })).toBeVisible();
  // F-270: azioni come icone nella barra strumenti, nel menu «⋯» sul telefono.
  const menu = page.getByRole('button', { name: 'Altre azioni' });
  if (info.project.name === 'mobile') await menu.click();
  await expect(page.getByRole('button', { name: 'Scarica CSV' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stampa' })).toBeVisible();
  if (info.project.name === 'mobile') await page.keyboard.press('Escape');

  await page.getByLabel('Statistica').selectOption('consumi');
  const mozzarella = tabella.getByRole('row').filter({ hasText: 'Mozzarella (demo)' });
  await expect(mozzarella.first().getByRole('cell', { name: /\d+,\d{2}\s€/ })).toBeVisible();

  await page.getByLabel('Statistica').selectOption('clienti');
  await expect(
    tabella.getByRole('cell', { name: 'Gastronomia Rossi (demo)' }).first(),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Quest’anno' }).click();
  await expect(page.getByRole('button', { name: 'Quest’anno' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
