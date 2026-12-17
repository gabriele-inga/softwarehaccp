/** E2E (F-276): la guida dal menu del profilo, sopra la pagina in cui si è, anche sul telefono. */
import { datiDemo, expect, test } from './fixture.js';

test('La guida si apre dal profilo, si cerca un argomento e si apre la pagina di cui parla', async ({
  page,
}) => {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  const nc = `/t/${datiDemo().tenantId}/nc`;
  await page.goto(nc);

  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('link', { name: 'Guida' }).click();
  const guida = page.getByRole('dialog', { name: 'Guida' });
  await expect(guida.getByRole('heading', { name: 'Da dove vuoi cominciare?' })).toBeVisible();

  // Due argomenti di fila, poi il tasto indietro: si chiude la guida, non si torna al primo.
  const cerca = guida.getByLabel('Cerca nella guida');
  await cerca.fill('password dimenticata');
  await guida.getByRole('link', { name: /Cambiare il nome o la password Il tuo account/ }).click();
  await expect(
    guida.getByRole('heading', { name: 'Cambiare il nome o la password' }),
  ).toBeFocused();
  await cerca.fill('tema scuro');
  await guida.getByRole('link', { name: /Aspetto chiaro o scuro Il tuo account/ }).click();
  await expect(guida.getByRole('heading', { name: 'Aspetto chiaro o scuro' })).toBeVisible();
  await page.goBack();
  await expect(guida).toBeHidden();
  await expect(page).toHaveURL(nc);

  // Dall'argomento alla pagina vera.
  await page.goto(`${nc}?finestra=guida&argomento=oggi-registri`);
  await guida.getByRole('link', { name: 'Apri Registri' }).click();
  await expect(guida).toBeHidden();
  await expect(page).toHaveURL(/\/registri$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Registri' })).toBeVisible();
});

test('Sul telefono la guida occupa lo schermo senza scorrere di lato', async ({ page }) => {
  await page.goto('/guida?argomento=primi-passi-muoversi');
  await expect(page.getByRole('heading', { name: 'Muoversi nel programma' })).toBeVisible();
  const larghezze = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(larghezze[0]).toBeLessThanOrEqual(larghezze[1] ?? 0);
});
