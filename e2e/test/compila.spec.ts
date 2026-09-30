/**
 * E2E (F-033): dal controllo di oggi alla registrazione di una temperatura con il tastierino, in
 * al massimo 3 interazioni dopo l'apertura del form.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Compilazione rapida: temperatura nei limiti in due tocchi', async ({ page, dati }) => {
  const demo = datiDemo();
  await dati.controlloApertoOra('Frigo latticini', demo.tenantId);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  // Da "Da fare" (o da "Fatti oggi" se l'altro progetto l'ha già registrato).
  await page.getByRole('link', { name: 'Registra Frigo latticini' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Frigo latticini' })).toBeVisible();
  await expect(
    page.getByText('Valori di ESEMPIO – da definire dal consulente HACCP'),
  ).toBeVisible();

  // 1) tasto "3"  2) Conferma
  await page.getByRole('button', { name: '3', exact: true }).click();
  await expect(page.getByText('Nei limiti', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('Registrazione salvata: nei limiti.')).toBeVisible();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  await page.getByRole('link', { name: 'Torna ai controlli di oggi' }).last().click();
  const fatti = page.getByRole('region', { name: /Fatti oggi/ });
  await expect(
    fatti
      .getByRole('link', { name: 'Registra Frigo latticini' })
      .filter({ hasText: 'nei limiti' })
      .first(),
  ).toBeVisible();
});
