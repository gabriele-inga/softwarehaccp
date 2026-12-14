/**
 * E2E (F-207): food cost nella "Trattoria da Esempio". Dai dati demo i ravioli hanno i costi dei
 * lotti di ricotta e mozzarella e i parametri: costo, margine e prezzo consigliato; la pizza ha
 * pomodori e basilico senza costo e si vede tra i "dati incompleti". I parametri si aprono ma non
 * si salvano (i due progetti girano in parallelo sugli stessi dati).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Food cost: costo dei ravioli, dati incompleti della pizza, filtro e parametri', async ({
  page,
}) => {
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
  await page.getByRole('link', { name: 'Food cost' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Food cost' })).toBeVisible();

  const ravioli = page.getByTestId('food-cost').filter({ hasText: 'Ravioli ricotta e mozzarella' });
  await expect(ravioli.getByText(/^Costo per kg: [\d,]+\s€$/)).toBeVisible();
  await expect(ravioli.getByText(/^Margine -?[\d,]+ %$/)).toBeVisible();
  await expect(ravioli.getByText(/^Prezzo consigliato [\d,.]+\s€$/)).toBeVisible();
  const pizza = page.getByTestId('food-cost').filter({ hasText: 'Pizza margherita' });
  await expect(pizza.getByText('Dati incompleti')).toBeVisible();
  await expect(pizza.getByText(/Mancano costo o peso di: .*Pomodori/)).toBeVisible();

  await page.getByLabel('Mostra').selectOption('incompleti');
  await expect(page.getByTestId('food-cost').filter({ hasText: 'Pizza margherita' })).toBeVisible();
  await expect(page.getByTestId('food-cost').filter({ hasText: 'Ravioli' })).toHaveCount(0);
  await page.getByLabel('Mostra').selectOption('tutti');

  await ravioli.getByRole('button', { name: 'Parametri' }).click();
  const modulo = ravioli.getByRole('form', { name: 'Parametri' });
  await expect(modulo.getByLabel('IVA (%)')).toHaveValue('10');
  await expect(modulo.getByLabel('Margine obiettivo (%)')).toHaveValue('65');
});
