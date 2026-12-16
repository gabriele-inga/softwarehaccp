/**
 * E2E (F-238): documento scritto nel software. Nuovo documento a blocchi salvato come prima
 * versione con il file Word, poi modifica del testo con la bozza automatica e seconda versione.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Documenti: scrivere un documento e salvarlo come versioni Word', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Documenti', exact: true }).first().click();
  await page.getByRole('link', { name: 'Scrivi un documento' }).click();
  const titolo = `Procedura scritta (${info.project.name})`;
  await page.getByLabel('Titolo', { exact: true }).fill(titolo);
  await page.getByLabel('Categoria').selectOption({ label: 'Procedure' });
  const editor = page.getByRole('region', { name: 'Contenuto' });
  await editor.getByRole('button', { name: 'Titolo', exact: true }).click();
  await editor.getByLabel('Testo').fill('Scopo');
  await editor.getByRole('button', { name: 'Paragrafo' }).click();
  await editor.getByLabel('Testo').nth(1).fill('Pulire **sempre** i piani di lavoro');
  await expect(page.getByRole('region', { name: 'Anteprima' }).locator('strong')).toHaveText(
    'sempre',
  );
  await page.getByRole('button', { name: 'Salva il documento' }).click();

  await expect(page.getByRole('heading', { level: 1, name: titolo })).toBeVisible();
  await expect(page.getByText(/\.docx/).first()).toBeVisible();

  // Modifica del testo: bozza automatica, poi seconda versione.
  await page.getByRole('link', { name: 'Scrivi o modifica il testo' }).click();
  const modifica = page.getByRole('region', { name: 'Contenuto' });
  await expect(modifica.getByLabel('Testo').first()).toHaveValue('Scopo');
  await modifica.getByRole('button', { name: 'Elenco' }).click();
  await modifica.getByLabel('Voce 1', { exact: true }).fill('Sgrassare');
  await expect(page.getByText(/Bozza salvata alle/)).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Salva come nuova versione' }).click();
  await expect(page.getByRole('heading', { level: 1, name: titolo })).toBeVisible();
  await expect(page.getByText(/Versione 2|v2|n\. 2/i).first()).toBeVisible();
});

test('Documenti: scrivere un documento partendo da un modello (F-251)', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/documenti/modelli/procedura-operativa`);
  await page.getByRole('link', { name: 'Scrivi un documento da questo modello' }).click();
  await expect(page.getByText(/Il testo parte dal modello «Procedura operativa/)).toBeVisible();
  const editor = page.getByRole('region', { name: 'Contenuto' });
  await expect(editor.getByLabel('Testo').first()).toHaveValue('Scopo e campo di applicazione');
  const titolo = `Procedura dal modello (${info.project.name})`;
  await page.getByLabel('Titolo', { exact: true }).fill(titolo);
  await page.getByLabel('Categoria').selectOption({ label: 'Procedure' });
  await page.getByRole('button', { name: 'Salva il documento' }).click();
  await expect(page.getByRole('heading', { level: 1, name: titolo })).toBeVisible();
  await expect(page.getByText(/\.docx/).first()).toBeVisible();
});
