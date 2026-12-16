/**
 * E2E (F-094): nel profilo la sezione delle notifiche push e il canale «Notifica push» nelle
 * preferenze. Il server E2E usa Vite in sviluppo, senza service worker: la sezione dice che qui
 * le push non sono disponibili (l'invio è provato nei test del worker con un servizio finto).
 */
import { apriProfilo, datiDemo, expect, test } from './fixture.js';

test('Profilo: notifiche push sul dispositivo e canale nelle preferenze', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  await apriProfilo(page, 'Notifiche');
  const push = page.getByRole('region', { name: 'Notifiche sul dispositivo' });
  await expect(push.getByText(/anche ad app chiusa/)).toBeVisible();
  await expect(push.getByText(/non può ricevere notifiche push qui/)).toBeVisible();

  const preferenze = page.getByRole('region', { name: 'Notifiche via email e push' });
  await expect(preferenze.getByRole('checkbox', { name: 'Notifica push' }).first()).toBeChecked();
});
