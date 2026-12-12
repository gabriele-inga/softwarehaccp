/**
 * E2E (F-232): qualifica fornitori della "Trattoria da Esempio". Dall'elenco dei fornitori si
 * apre la scheda della latteria (qualificata, scheda tecnica nell'archivio documenti), poi
 * l'ortofrutta sospesa e al ricevimento l'avviso sullo stato. Solo sul desktop (i due progetti
 * girano in parallelo sugli stessi dati) una nuova valutazione con motivazione obbligatoria.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Qualifica fornitori: scheda, valutazione motivata e avviso al ricevimento', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('rossi@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/impostazioni/fornitori`);
  await page.getByRole('link', { name: 'Scheda di Latteria Val di Sole (demo)' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Latteria Val di Sole (demo)' }),
  ).toBeVisible();
  await expect(page.getByText(/Non è un’attestazione sul fornitore/)).toBeVisible();
  await expect(page.getByText('IT 00 000 CE (demo)')).toBeVisible();
  await expect(page.getByText('Documentazione completa', { exact: false }).first()).toBeVisible();
  // Il documento del fornitore si apre dall'archivio documenti (stesso download di F-055).
  await page.getByRole('link', { name: 'Apri Scheda tecnica mozzarella' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Scheda tecnica mozzarella' }),
  ).toBeVisible();
  await page.goBack();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  await page.goto(`/t/${demo.tenantId}/impostazioni/fornitori`);
  await page.getByRole('link', { name: 'Scheda di Ortofrutta Bianchi (demo)' }).click();
  await expect(page.getByText('Sospeso').first()).toBeVisible();

  if (info.project.name === 'desktop') {
    await page.goto(`/t/${demo.tenantId}/impostazioni/fornitori`);
    await page.getByRole('link', { name: 'Scheda di Carni Rossi (demo)' }).click();
    await page.getByRole('button', { name: 'Nuova valutazione' }).click();
    await page.getByLabel('Nuovo stato').selectOption({ label: 'Qualificato' });
    await page.getByRole('button', { name: 'Salva la valutazione' }).click();
    await expect(page.getByText('Campo obbligatorio').first()).toBeVisible();
    await page.getByLabel('Motivazione').fill('Scheda tecnica ricevuta (E2E)');
    await page.getByRole('button', { name: 'Salva la valutazione' }).click();
    await expect(page.getByText('Scheda tecnica ricevuta (E2E)')).toBeVisible();
  }

  // Al ricevimento il Dipendente vede l'avviso sul fornitore sospeso (decisione sua).
  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page
    .getByRole('region', { name: /A evento/ })
    .getByRole('link', { name: 'Registra Ricevimento merci' })
    .click();
  await page.getByLabel('Fornitore').selectOption({ label: 'Ortofrutta Bianchi (demo)' });
  await expect(
    page.getByText(/Fornitore sospeso: controlla con attenzione la merce/),
  ).toBeVisible();
});
