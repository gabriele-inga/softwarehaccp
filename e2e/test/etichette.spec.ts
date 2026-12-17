/** E2E (F-304): etichetta del prodotto demo con allergeni evidenziati, mancanze e lotto. */
import type { Page, TestInfo } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

/** F-270: le altre pagine dell'etichetta sono icone in testa; sul telefono, nel menu «⋯». */
async function menuPagina(page: Page, info: TestInfo) {
  if (info.project.name === 'mobile')
    await page.getByRole('main').getByRole('button', { name: 'Altre azioni' }).click();
}

test('Etichetta: anteprima del prodotto demo e lotto di stampa', async ({ page, browser }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Etichetta del prodotto' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Etichetta di Pizza margherita (demo)' }),
  ).toBeVisible();
  // Dati demo: denominazione e durata compilate dall'operatore (valori di fantasia).
  await expect(page.getByLabel('Denominazione dell’alimento')).toHaveValue('Pizza margherita');
  const anteprima = page.getByRole('region', { name: 'Anteprima' });
  // Mozzarella: il nome non richiama il latte, si aggiunge la denominazione in grassetto.
  await expect(anteprima.locator('strong', { hasText: 'latte' })).toBeVisible();
  await expect(anteprima.getByText(/Da consumare entro il \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  // F-335: sede dello stabilimento dai dati salvati.
  await expect(anteprima.getByText(/^Stabilimento: Laboratorio demo/)).toBeVisible();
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
  // Il primo «Formato» è quello dell'etichetta (poi c'è il formato di stampa, F-307).
  await page.getByLabel('Formato').first().selectOption({ label: 'Cartello per prodotto sfuso' });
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
  await expect(pubblica.getByText(/Laboratorio demo, via dei Forni 2/)).toBeVisible();
  await expect(pubblica.getByText(/PZ-1/)).toHaveCount(0);
  expect(await ospite.cookies()).toEqual([]);
  await ospite.close();
});

test('Etichetta: impaginazione dell’azienda con ordine e carattere (F-308)', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/etichette/impaginazione`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Impaginazione delle etichette' }),
  ).toBeVisible();
  await expect(page.getByText('1. Denominazione')).toBeVisible();
  // Quantità netta subito dopo la denominazione: stesso campo visivo (art. 13 par. 5).
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Sposta su Quantità netta' }).click();
  }
  await expect(page.getByText('2. Quantità netta')).toBeVisible();
  await page.getByLabel('Dimensione del carattere').selectOption('125');
  await page.getByRole('button', { name: 'Salva l’impaginazione' }).click();
  await expect(page.getByText('Impaginazione salvata.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('2. Quantità netta')).toBeVisible();
  await expect(page.getByLabel('Dimensione del carattere')).toHaveValue('125');
  // Ripristino dello standard, così gli altri test vedono l'ordine di partenza.
  await page.getByRole('button', { name: 'Ripristina l’ordine standard' }).click();
  await page.getByRole('button', { name: 'Salva l’impaginazione' }).click();
  await expect(page.getByText('Impaginazione salvata.')).toBeVisible();
});

test('Etichetta: bozza per l’esportazione negli Stati Uniti e in Canada (F-310)', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Etichetta del prodotto' }).click();
  await menuPagina(page, info);
  await page.getByRole('link', { name: /Etichetta per l’esportazione/ }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: /Etichetta per l’esportazione/ }),
  ).toBeVisible();
  // Mozzarella: latte; la farina diventa «Wheat» con il cereale da confermare.
  await expect(page.locator('strong', { hasText: 'Milk' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Nutrition Facts' })).toBeVisible();
  await page.getByLabel('Paese di destinazione').selectOption('canada');
  await expect(
    page.getByRole('table', { name: 'Nutrition Facts / Valeur nutritive' }),
  ).toBeVisible();
  await expect(page.getByText(/anche in francese/)).toBeVisible();
});

test('Etichetta: traduzione in inglese e anteprima con le diciture ufficiali (F-311)', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Etichetta del prodotto' }).click();
  await menuPagina(page, info);
  await page.getByRole('link', { name: 'Traduzioni dell’etichetta' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: /Traduzioni dell’etichetta/ }),
  ).toBeVisible();
  await page.getByLabel('Denominazione').fill('Margherita pizza');
  await page.getByRole('button', { name: 'Salva le traduzioni' }).click();
  await expect(page.getByText('Traduzioni salvate.')).toBeVisible();
  await page.getByRole('link', { name: 'Torna all’etichetta' }).click();
  await page.getByLabel('Lingua dell’etichetta').selectOption('en');
  const anteprima = page.getByRole('region', { name: 'Anteprima' });
  await expect(anteprima.getByText('Margherita pizza')).toBeVisible();
  await expect(anteprima.getByText('Ingredients:')).toBeVisible();
  await expect(anteprima.getByText(/Use by \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  // Ingredienti non tradotti: restano in italiano e si segnala.
  await expect(anteprima.getByText(/traduzioni mancanti/)).toBeVisible();
});

test('Etichetta: Regno Unito e Svizzera con i loro dati (F-337)', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Etichetta del prodotto' }).click();
  const anteprima = page.getByRole('region', { name: 'Anteprima' });
  const paese = page.getByLabel('Paese di vendita');
  await expect(anteprima.getByText(/^Stabilimento: /)).toBeVisible();

  // Regno Unito: in inglese, con l'importatore; lo stabilimento serve solo in Italia.
  await paese.selectOption({ label: 'Regno Unito' });
  await expect(anteprima.getByText(/^Imported by: Demo Foods Ltd/)).toBeVisible();
  await expect(anteprima.getByText('Ingredients:')).toBeVisible();
  await expect(anteprima.getByText(/^Stabilimento: /)).toHaveCount(0);

  // Svizzera: paese di produzione e «Può contenere» subito dopo gli ingredienti.
  await paese.selectOption({ label: 'Svizzera' });
  await expect(anteprima.getByText('Paese di produzione: Italia')).toBeVisible();
  await expect(anteprima.locator('p', { hasText: 'Ingredienti:' }).locator('+ p')).toContainText(
    /^Può contenere.*soia/,
  );
  await page.getByLabel('Lingua dell’etichetta').selectOption('de');
  await expect(anteprima.getByText('Produktionsland: Italien')).toBeVisible();
  // Negli E2E il worker non gira: si controlla che il PDF sia chiesto per il paese e la lingua scelti
  // (il documento è provato in `apps/worker/src/export-etichetta.test.ts`).
  const richiesta = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith(`/t/${demo.tenantId}/export`),
  );
  await page.getByRole('button', { name: 'Scarica l’etichetta in PDF' }).click();
  const risposta = await richiesta;
  expect(risposta.ok()).toBe(true);
  expect(risposta.request().postDataJSON()).toMatchObject({ mercato: 'ch', lingua: 'de' });
});
