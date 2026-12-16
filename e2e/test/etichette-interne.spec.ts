/**
 * E2E (F-103, F-144): il Dipendente stampa le etichette interne dei ravioli della demo, con la
 * bonifica registrata collegata.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Etichette interne: proposta dalla ricetta, stampa registrata', async ({ page }) => {
  const demo = datiDemo();
  // La finestra di stampa del browser non si apre nei test: si conta la chiamata.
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
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Etichette interne' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Etichette interne' })).toBeVisible();
  // Dai dati demo: una stampa già registrata. Il numero si cerca senza `\b`: nella tabella il testo
  // delle celle vicine è attaccato («lotto 20261214-12 etichette»).
  const stampate = (etichette: RegExp) =>
    page
      .getByTestId('etichette-stampate')
      .filter({ hasText: 'Ravioli ricotta e mozzarella (demo)' })
      .filter({ hasText: etichette });
  await expect(stampate(/2 etichette/).first()).toBeVisible();

  // F-270: la stampa si prepara nel pannello.
  await page.getByRole('button', { name: 'Stampa etichette' }).click();
  const scelta = page.getByRole('dialog').getByLabel('Preparazione');
  const valore = await scelta
    .locator('option', { hasText: 'Ravioli ricotta e mozzarella (demo)' })
    .getAttribute('value');
  await scelta.selectOption(valore ?? '');
  await expect(page.getByLabel('Conservazione')).toHaveValue('In frigorifero (demo)');
  await expect(page.getByLabel('Da consumare entro')).not.toHaveValue('');
  await expect(
    page.getByRole('region', { name: 'Anteprima dell’etichetta' }).getByText(/Latte/),
  ).toBeVisible();
  // F-144: bonifica del salmone della demo (registrazione F-147) collegata all'etichetta.
  const abbattimento = page.getByRole('combobox', { name: 'Abbattimento o bonifica' });
  const bonifica = await abbattimento
    .locator('option', { hasText: 'Salmone per tartare (demo)' })
    .getAttribute('value');
  await abbattimento.selectOption(bonifica ?? '');
  await expect(
    page
      .getByRole('region', { name: 'Anteprima dell’etichetta' })
      .getByText(/Abbattimento\/bonifica: .*-21 °C al cuore · Completato/),
  ).toBeVisible();
  await page.getByLabel('Numero di etichette').fill('3');
  await page.getByRole('button', { name: 'Registra e stampa' }).click();
  await expect(page.getByText(/Registrate 3 etichette/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { stampe: number }).stampe)).toBe(1);
  await expect(stampate(/3 etichette/).first()).toBeVisible();
});
