/**
 * E2E (F-173): storico di pulizie e sanificazioni per addetto sui dati demo (due settimane
 * registrate a turno da Ahmed, Giulia e Marco, con due inserimenti tardivi), filtro per addetto
 * e stessa sezione nella modalità ispezione. Su mobile schede, su desktop tabella.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Storico pulizie: chi e quando, filtri e modalità ispezione', async ({ page }, info) => {
  const demo = datiDemo();
  const mobile = info.project.name === 'mobile';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/pulizie`);
  await page.getByRole('link', { name: 'Storico delle pulizie e sanificazioni' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Storico di pulizie e sanificazioni' }),
  ).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /esecuzioni/ })).toBeVisible();
  const elenco = page
    .getByRole('main')
    .getByRole(mobile ? 'list' : 'table', { name: 'Storico di pulizie e sanificazioni' });
  await expect(elenco).toBeVisible();
  await expect(elenco.getByText(/Ahmed Karim/).first()).toBeVisible();
  await expect(elenco.getByText(/Inserita in ritardo/).first()).toBeVisible();
  await expect(elenco.getByText('Sanificazione').first()).toBeVisible();

  // Filtro per addetto: restano solo le esecuzioni di Giulia.
  await page.getByRole('button', { name: 'Filtri', exact: true }).click();
  await page.getByLabel('Addetto').selectOption({ label: 'Giulia Verdi' });
  await expect(elenco.getByText(/Ahmed Karim/)).toHaveCount(0);
  await expect(elenco.getByText(/Giulia Verdi/).first()).toBeVisible();
  // Filtro per locale e attività insieme.
  await page.getByLabel('Locale').selectOption({ label: 'Cucina' });
  await page.getByLabel('Attività').selectOption({ label: 'Sanificazione' });
  await expect(elenco.getByText('Pulizia', { exact: true })).toHaveCount(0);

  // Modalità ispezione: stessa sezione, con addetto e inserimenti tardivi.
  await page.goto(`/t/${demo.tenantId}/ispezione`);
  const sezione = page.getByRole('region', { name: 'Pulizie e sanificazioni' });
  await expect(sezione).toBeVisible();
  await expect(sezione.getByText(/inserita in ritardo/).first()).toBeVisible();
  await expect(sezione.getByText(/Giulia Verdi/).first()).toBeVisible();
});
