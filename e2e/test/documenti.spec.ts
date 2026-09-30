/** E2E (F-055): archivio documenti con i dati demo; nuovo documento con PDF. */
import { datiDemo, expect, test } from './fixture.js';

test('Documenti: archivio, scadenze, nuovo documento', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Documenti', exact: true }).first().click();
  await expect(
    page
      .getByRole('region', { name: 'In scadenza o scaduti' })
      .getByText('Contratto di disinfestazione'),
  ).toBeVisible();
  const contratto = page.getByRole('link', { name: 'Apri Contratto di disinfestazione' });
  await expect(contratto).toContainText('in scadenza');
  await contratto.click();
  await expect(page.getByRole('link', { name: /^Scarica / })).toBeVisible();

  await page.getByRole('link', { name: 'Torna ai documenti' }).click();
  await page.getByRole('link', { name: 'Nuovo documento' }).click();
  const titolo = `Attestato corso (${info.project.name})`;
  await page.getByLabel('Titolo').fill(titolo);
  await page.getByLabel('Categoria').selectOption({ label: 'Procedure' });
  await page.getByLabel('File (PDF o immagine)').setInputFiles({
    name: 'attestato.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nattestato di prova'),
  });
  await page.getByRole('button', { name: 'Salva il documento' }).click();
  await expect(page.getByRole('heading', { level: 1, name: titolo })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Scarica attestato.pdf' })).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
