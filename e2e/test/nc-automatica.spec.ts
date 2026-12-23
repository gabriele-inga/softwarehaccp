/**
 * E2E (F-052): una temperatura fuori limite su un punto con NC automatica apre la non
 * conformità, collegata alla registrazione e con l'azione correttiva come azione immediata.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Fuori limite ⇒ non conformità automatica', async ({ page, dati }) => {
  const demo = datiDemo();
  const puntoId = await dati.puntoId('Congelatore 1', demo.tenantId);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  await page.goto(`/t/${demo.tenantId}/compila/${puntoId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Congelatore 1' })).toBeVisible();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await expect(page.getByText(/Fuori limite/).first()).toBeVisible();
  const azione = page.getByRole('group', {
    name: 'Che cosa hai fatto per sistemare? (obbligatorio)',
  });
  await expect(azione.getByText(/Verrà aperta una non conformità/)).toBeVisible();
  await azione.getByLabel('Chiamato il tecnico').check();
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(
    page.getByText('Registrazione salvata: fuori limite, azione correttiva registrata.'),
  ).toBeVisible();
  await expect(page.getByText('È stata aperta una non conformità.')).toBeVisible();

  await page.getByRole('link', { name: 'Vedi la non conformità' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^NC-\d{4}-\d{4}$/ })).toBeVisible();
  await expect(page.getByText('Congelatore 1: valore fuori limite')).toBeVisible();
  await expect(page.getByText(/^Rilevata il .* \(automatica\)/)).toBeVisible();
  await expect(page.getByText('Maggiore', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('Azione immediata')).toHaveValue('Chiamato il tecnico');
  await page.getByRole('link', { name: 'Vedi la registrazione collegata' }).click();
  await expect(page.getByRole('link', { name: /^Non conformità NC-/ })).toBeVisible();

  // Nei dati demo ci sono già NC automatiche dei fuori limite di Frigo carni (F-086: più d'una).
  await page.getByRole('link', { name: 'Non conformità', exact: true }).first().click();
  await expect(
    page.getByRole('link', { name: /Frigo carni: valore fuori limite/ }).first(),
  ).toBeVisible();
});
