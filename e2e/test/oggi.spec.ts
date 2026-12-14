/** E2E (F-032): il Dipendente vede i controlli attesi della sua sede nella schermata "Oggi". */
import { datiDemo, expect, test } from './fixture.js';

test('Oggi: i controlli attesi della sede, da fare ora', async ({ page, dati }) => {
  const demo = datiDemo();
  await dati.controlloApertoOra('Frigo carni', demo.tenantId);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  await expect(page.getByTestId('azienda-attiva')).toContainText('Via Roma 1');
  const daFare = page.getByRole('region', { name: 'Da fare' });
  // La finestra aperta ora (le altre di Frigo carni sono "più tardi").
  await expect(
    daFare
      .getByRole('link', { name: 'Registra Frigo carni' })
      .filter({ hasText: 'da fare ora' })
      .first(),
  ).toBeVisible();
  // Nessun elemento più largo dello schermo (360 px sul progetto mobile).
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
