/** E2E (F-025): avvio guidato completo di una nuova azienda da smartphone. */
import { codiceTotp, expect, test } from './fixture.js';

test('Avvio guidato: azienda, sede, invito, registri', async ({ page, dati }, info) => {
  test.skip(info.project.name !== 'mobile', 'Procedura verificata da smartphone');
  const u = await dati.utente();
  // L'Amministratore deve avere la 2FA: la attiviamo prima (codice dell'intervallo successivo).
  const segreto = await dati.attivaDueFattori(u);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Codice').fill(codiceTotp(segreto, Date.now() + 30_000));
  await page.getByRole('button', { name: 'Verifica' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Crea la tua azienda' })).toBeVisible();
  await page.getByLabel('Ragione sociale').fill('Osteria Avvio E2E');
  await page.getByRole('button', { name: 'Crea l’azienda' }).click();

  await expect(page.getByText('Passo 1 di 4')).toBeVisible();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByLabel('Nome della sede').fill('Via Garibaldi 5');
  await page.getByLabel('Locali o aree (facoltativi)').fill('Cucina, Sala');
  await page.getByRole('button', { name: 'Aggiungi la sede' }).click();
  await expect(page.getByRole('list', { name: 'Sedi aggiunte' })).toContainText('Via Garibaldi 5');

  // Riprendibile: ricaricando si torna al passo raggiunto.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Sedi e locali' })).toBeVisible();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByLabel('Email').fill(`consulente-${Date.now()}@esempio.it`);
  await page.getByRole('button', { name: 'Invia l’invito' }).click();
  await expect(page.getByText(/Invito inviato a/)).toBeVisible();
  await page.getByRole('button', { name: 'Avanti' }).click();

  await expect(page.getByText(/Limiti e frequenze devono essere definiti/)).toBeVisible();
  await page.getByLabel('Temperatura di frigoriferi e congelatori').check();
  await page.getByRole('button', { name: 'Termina e vai alla pagina iniziale' }).click();
  await expect(page.getByRole('banner')).toContainText('Osteria Avvio E2E');
  await expect(page.getByText('Passo 4 di 4')).toBeHidden();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
