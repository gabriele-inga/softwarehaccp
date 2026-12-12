/** E2E (F-304): etichetta del prodotto demo con allergeni evidenziati, mancanze e lotto. */
import { datiDemo, expect, test } from './fixture.js';

test('Etichetta: anteprima del prodotto demo e lotto di stampa', async ({ page, browser }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('link', { name: 'Etichetta del prodotto' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Etichetta di Pizza margherita (demo)' }),
  ).toBeVisible();
  // Dati demo: denominazione e durata compilate dall'operatore (valori di fantasia).
  await expect(page.getByLabel('Denominazione dell’alimento')).toHaveValue('Pizza margherita');
  const anteprima = page.getByRole('region', { name: 'Anteprima' });
  // Mozzarella: il nome non richiama il latte, si aggiunge la denominazione in grassetto.
  await expect(anteprima.locator('strong', { hasText: 'latte' })).toBeVisible();
  await expect(anteprima.getByText(/Da consumare entro il \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  // Il sugo ha materie prime senza scheda: allergeni e nutrizione da completare.
  await expect(anteprima.getByText(/allergeni non indicati/)).toBeVisible();
  await page.getByLabel('Lotto', { exact: true }).fill('PZ-1');
  await expect(anteprima.getByText('L PZ-1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Scarica l’etichetta in PDF' })).toBeVisible();
  // F-306: GTIN dimostrativo e GS1-128 con data e lotto.
  await expect(page.getByLabel('GTIN (codice EAN) del prodotto')).toHaveValue('9520123456788');
  await page.getByLabel('Codice da stampare').selectOption('gs1_128');
  await expect(anteprima.getByText(/\(01\)09520123456788\(17\)\d{6}\(10\)PZ-1/)).toBeVisible();
  // F-305: cartello per lo sfuso con il prezzo al kg, senza lotto né data.
  await page.getByLabel('Formato').selectOption({ label: 'Cartello per prodotto sfuso' });
  await page.getByLabel('Prezzo al kg (€)').fill('18');
  await expect(anteprima.getByText('Prezzo al kg: € 18,00/kg')).toBeVisible();
  await expect(anteprima.getByText('L PZ-1')).toHaveCount(0);
  await expect(anteprima.getByText(/Da consumare entro/)).toHaveCount(0);

  // F-309: la pagina pubblica dei dati demo si apre senza accesso (altro contesto del browser).
  const link = await page
    .getByRole('region', { name: 'Pagina pubblica del prodotto (e-label)' })
    .getByRole('link')
    .getAttribute('href');
  expect(link).toMatch(/\/e\?t=[0-9a-f]{64}$/);
  const ospite = await browser.newContext();
  const pubblica = await ospite.newPage();
  await pubblica.goto(link ?? '');
  await expect(pubblica.getByRole('heading', { level: 1, name: 'Pizza margherita' })).toBeVisible();
  await expect(pubblica.locator('strong', { hasText: 'latte' }).first()).toBeVisible();
  await expect(pubblica.getByText(/PZ-1/)).toHaveCount(0);
  expect(await ospite.cookies()).toEqual([]);
  await ospite.close();
});
