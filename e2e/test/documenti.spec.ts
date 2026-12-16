/** E2E (F-055, F-056): archivio documenti con i dati demo; nuovo documento e nuova versione. */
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
  // F-263: l'elenco si apre dalla card del tipo.
  await page.getByRole('link', { name: /^Tutti i documenti/ }).click();
  const contratto = page.getByRole('link', { name: 'Apri Contratto di disinfestazione' });
  await expect(contratto).toContainText('in scadenza');
  await contratto.click();
  await expect(page.getByRole('button', { name: /^Apri / }).first()).toBeVisible();

  await page.getByRole('link', { name: 'Torna ai documenti' }).click();
  await page.getByRole('link', { name: 'Nuovo documento' }).click();
  const titolo = `Attestato corso (${info.project.name})`;
  // F-270: sotto il pannello resta l'elenco con i suoi filtri («Cerca per titolo»).
  const modulo = page.getByRole('dialog', { name: 'Nuovo documento' });
  await modulo.getByLabel('Titolo').fill(titolo);
  await modulo.getByLabel('Categoria').selectOption({ label: 'Procedure' });
  await modulo.getByLabel('File (PDF o immagine)').setInputFiles({
    name: 'attestato.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nattestato di prova'),
  });
  await modulo.getByRole('button', { name: 'Salva il documento' }).click();
  await expect(page.getByRole('heading', { level: 1, name: titolo })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apri attestato.pdf' })).toBeVisible();

  // F-056: nuova versione; la precedente resta scaricabile.
  await page.getByRole('button', { name: 'Carica una nuova versione' }).click();
  await page.getByLabel('File (PDF o immagine)').setInputFiles({
    name: 'attestato-2.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nattestato aggiornato'),
  });
  await page.getByLabel('Note (facoltative)').fill('Rinnovo');
  await page.getByRole('button', { name: 'Salva la nuova versione' }).click();
  await expect(page.getByText('Nuova versione salvata.')).toBeVisible();
  const versioni = page.getByRole('region', { name: 'Versioni' });
  await expect(versioni.getByText('Versione 2 · in vigore')).toBeVisible();
  await expect(versioni.getByText('Versione 1', { exact: true })).toBeVisible();
  await expect(versioni.getByRole('button', { name: 'Apri attestato.pdf' })).toBeVisible();
  await expect(versioni.getByRole('button', { name: 'Apri attestato-2.pdf' })).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
