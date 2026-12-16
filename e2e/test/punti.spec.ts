/** E2E (F-137): il consulente/Amministratore crea e configura un punto di controllo da smartphone. */
import { datiDemo, expect, test } from './fixture.js';

test('crea un punto con la procedura guidata e lo configura', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  const nome = `Frigo bibite ${info.project.name}`;
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Punti di controllo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Punti di controllo' })).toBeVisible();
  await expect(page.getByText(/definiti dal consulente HACCP/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo punto di controllo' }).click();
  await page.getByLabel(/Un punto per riga/).fill(nome);
  await page.getByRole('button', { name: 'Crea i punti' }).click();

  // F-270: tabella su desktop, righe sul telefono.
  const voce = page.getByRole('main').locator('tr, li').filter({ hasText: nome });
  await expect(voce).toContainText('Configurazione incompleta');
  await voce.getByRole('link').click();
  // ESEMPIO – da definire dal consulente HACCP: valori usati solo dal test.
  await page.getByLabel('Temperatura: massimo (°C)').fill('4');
  await page.getByLabel('Quando si esegue').selectOption('a_evento');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText('Punto di controllo salvato.')).toBeVisible();
  await expect(page.getByText('Configurato', { exact: true })).toBeVisible();
});
