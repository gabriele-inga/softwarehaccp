/**
 * E2E (F-072, ridisegnato in F-262): la Responsabile entra nel cruscotto della sede e va alle
 * liste filtrate.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Cruscotto della Responsabile', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cruscotto' })).toBeVisible();
  await expect(page.getByText(/non la conformità normativa/)).toBeVisible();
  await expect(page.getByText('Indice di completamento dei controlli')).toBeVisible();
  await page.getByRole('button', { name: '7 giorni' }).click();
  // Dai dati demo: almeno una NC aperta e un documento in scadenza.
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Apri le non conformità' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Apri le registrazioni fuori limite' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Registri' })).toBeVisible();
  // F-270: sul telefono i filtri stanno nel pannellino «Filtri» della barra.
  if (info.project.name === 'mobile') await page.getByRole('button', { name: /^Filtri/ }).click();
  await expect(page.getByLabel('Esito')).toHaveValue('non_conforme');
  await page.goBack();
  // F-262: l'azione rapida è un pulsante del banner su desktop («Registra un controllo») e un
  // riquadro su telefono («Controlli di oggi»): una sola delle due è nel documento.
  await page
    .getByRole('main')
    .getByRole('link', { name: /^(Controlli di oggi|Registra un controllo)$/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
