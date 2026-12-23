/**
 * E2E (F-033): dal controllo di oggi alla registrazione di una temperatura con il tastierino, in
 * al massimo 3 interazioni dopo l'apertura del form.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Compilazione rapida: temperatura nei limiti in due tocchi', async ({ page, dati }, info) => {
  const demo = datiDemo();
  // Un punto per progetto: i due progetti girano in parallelo sugli stessi dati demo.
  const punto = info.project.name === 'mobile' ? 'Frigo latticini' : 'Cella verdure';
  await dati.controlloApertoOra(punto, demo.tenantId);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  await page
    .getByRole('region', { name: /Da fare/ })
    .getByRole('link', { name: `Registra ${punto}` })
    .filter({ hasText: 'da fare ora' })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: punto })).toBeVisible();
  // F-409: chi registra vede i limiti, non l'avviso sui valori di esempio.
  await expect(page.getByText('Limiti impostati:')).toBeVisible();
  await expect(page.getByText(/Limiti di ESEMPIO/)).toHaveCount(0);

  // 1) tasto "3"  2) Conferma
  await page.getByRole('button', { name: '3', exact: true }).click();
  await expect(page.getByText('Nei limiti', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('Fatto! Valori nei limiti.')).toBeVisible();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  await page.getByRole('link', { name: 'Torna ai controlli di oggi' }).last().click();
  const fatti = page.getByRole('region', { name: /Fatti oggi/ });
  await expect(
    fatti
      .getByRole('link', { name: `Vedi la registrazione di ${punto}` })
      .filter({ hasText: 'nei limiti' })
      .first(),
  ).toBeVisible();
});
