/**
 * E2E (F-145): il Dipendente stampa le etichette interne sul rotolo della demo e le ristampa dal
 * registro; ogni stampa resta nel registro.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Etichette interne: formato rotolo e ristampa dal registro', async ({ page }) => {
  const demo = datiDemo();
  await page.addInitScript(() => {
    const w = window as unknown as { stampe: number; print: () => void };
    w.stampe = 0;
    w.print = () => {
      w.stampe += 1;
    };
  });
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  await page.goto(`/t/${demo.tenantId}/etichette-interne`);
  // F-270: la stampa si prepara nel pannello.
  await page.getByRole('button', { name: 'Stampa etichette' }).click();
  const scelta = page.getByRole('dialog').getByLabel('Preparazione');
  const valore = await scelta
    .locator('option', { hasText: 'Ravioli ricotta e mozzarella (demo)' })
    .getAttribute('value');
  await scelta.selectOption(valore ?? '');
  const formato = page.getByRole('combobox', { name: 'Formato di stampa' });
  await expect(formato.locator('option', { hasText: 'Rotolo 62 × 29 mm (demo)' })).toHaveCount(1);
  await formato.selectOption({ label: 'Rotolo 62 × 29 mm (demo)' });
  await page.getByLabel('Numero di etichette').fill('4');
  await page.getByRole('button', { name: 'Registra e stampa' }).click();
  await expect(page.getByText(/Registrate 4 etichette/)).toBeVisible();
  // Rotolo: una pagina per etichetta, grande quanto l'etichetta.
  await expect(page.locator('[data-formato] > section')).toHaveCount(4);
  expect(await page.locator('[data-formato] style').textContent()).toContain('size: 62mm 29mm');

  // Ristampa dal registro della prima stampa dei dati demo (2 etichette su A4).
  await page
    .getByRole('button', { name: /^Ristampa le etichette di Ravioli ricotta e mozzarella/ })
    .last()
    .click();
  await page.getByLabel('Etichette da ristampare').fill('1');
  await page.getByRole('button', { name: 'Registra la ristampa e stampa' }).click();
  await expect(page.getByText('Ristampa registrata (etichette: 1).')).toBeVisible();
  await expect(
    page
      .getByTestId('etichette-stampate')
      // Senza `\b`: nella tabella il testo delle celle vicine è attaccato («…-21 etichetta»).
      .filter({ hasText: /1 etichetta/ })
      .filter({ hasText: 'Ristampa' })
      .first(),
  ).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { stampe: number }).stampe)).toBe(2);
});
