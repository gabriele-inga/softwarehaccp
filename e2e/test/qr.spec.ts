/** E2E (F-036): etichette QR in PDF e apertura del form dal link del QR. */
import { datiDemo, expect, test } from './fixture.js';

test('QR: etichette PDF e link del QR che apre il punto', async ({ page, dati }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/punti-controllo`);
  // F-237: le etichette si aprono nel visualizzatore (scaricabili da lì).
  const risposta = page.waitForResponse((r) => r.url().includes('/punti-controllo/etichette.pdf'));
  // F-270: sul telefono le azioni della barra stanno nel menu «⋯».
  if (info.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Altre azioni', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Stampa le etichette QR (PDF)' }).click();
  const pdf = await risposta;
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(page.getByRole('dialog', { name: 'Etichette QR (PDF)' })).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi' }).click();

  // Il Dipendente apre il link del QR (come dalla fotocamera del telefono).
  const token = await dati.qrToken('Frigo carni', demo.tenantId);
  await page.context().clearCookies();
  await page.goto(`/qr/${token}`);
  await page.waitForURL(/\/accedi/);
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Frigo carni' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Conferma' })).toBeVisible();
});
