/**
 * E2E (F-153): nuova azienda, nuovo piano e bozza preparata dal questionario (fasi nel diagramma,
 * sezioni vuote compilate con le risposte). Ogni progetto usa un utente e un'azienda propri.
 */
import { expect, test } from './fixture.js';

test('Piano guidato da questionario', async ({ page, dati }) => {
  const u = await dati.utente();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Ragione sociale').fill('Bar Questionario E2E');
  await page.getByRole('button', { name: 'Crea l’azienda' }).click();
  await expect(page.getByText('Passo 1 di 4')).toBeVisible();
  const tenantId = new URL(page.url()).pathname.split('/')[2] ?? '';

  await page.goto(`/t/${tenantId}/piano`);
  await page.getByRole('button', { name: 'Nuovo piano' }).click();
  const nuovo = page.getByRole('form', { name: 'Nuovo piano' });
  await nuovo.getByLabel('Titolo del piano').fill('Piano del bar');
  await nuovo.getByRole('button', { name: 'Crea il piano' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Piano del bar' })).toBeVisible();

  await page.getByText('Prepara la bozza con il questionario').click();
  await page.getByLabel('Tipo di attività').selectOption('bar');
  const fasi = page.getByRole('group', { name: 'Fasi di lavoro' });
  await expect(fasi.getByLabel('Somministrazione')).toBeChecked();
  await expect(fasi.getByLabel('Cottura')).not.toBeChecked();
  await page.getByLabel('Macchina del ghiaccio').check();
  await page.getByLabel('Prodotti (facoltativo)').fill('Caffetteria e panini');
  // Le domande stanno nel pannello laterale (F-270): il pulsante in pagina ha un nome più lungo.
  await page.getByRole('button', { name: 'Prepara la bozza', exact: true }).click();

  await expect(page.getByText(/Bozza preparata: \d+ fasi nel diagramma/)).toBeVisible();
  await expect(page.getByText('Prepara la bozza con il questionario')).toBeHidden();
  await expect(page.getByText('Caffetteria e panini').first()).toBeVisible();
  await expect(page.getByText('Macchina del ghiaccio').first()).toBeVisible();
  await expect(page.getByText(/Ricevimento delle merci/).first()).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
