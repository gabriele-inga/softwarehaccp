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

test('F-438: il glossario spiega le sigle e la ricerca lo trova', async ({ page }) => {
  await page.goto('/guida');
  await page.getByLabel('Cerca nella guida').fill('MOCA');
  await page
    .getByRole('link', { name: /MOCA: materiali e oggetti a contatto con gli alimenti/ })
    .click();
  await expect(
    page.getByRole('heading', { name: 'MOCA: materiali e oggetti a contatto con gli alimenti' }),
  ).toBeVisible();
  await expect(page.getByText('Riferimento: Reg. (CE) n. 1935/2004, art. 1.')).toBeVisible();
  await page.goto('/guida?argomento=glossario');
  await expect(page.getByRole('heading', { name: 'Glossario' })).toBeVisible();
  for (const sigla of ['NC', 'CCP', 'DDT', 'SCIA', 'PIN', 'QR']) {
    await expect(page.getByRole('link', { name: new RegExp(`^${sigla}: `) }).first()).toBeVisible();
  }
});

test('F-292: dal nome di una pagina in un passo si apre la pagina e la guida resta accanto', async ({
  page,
}) => {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  const azienda = `/t/${datiDemo().tenantId}`;
  await page.goto(`${azienda}/registri?finestra=guida&argomento=oggi-controlli`);
  const finestra = page.getByRole('dialog', { name: 'Guida' });
  await finestra.locator('ol').getByRole('link', { name: 'Controlli di oggi' }).first().click();
  await expect(finestra).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${azienda}/oggi$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  const senzaScorrereDiLato = async () => {
    const [tutto, visibile] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(tutto).toBeLessThanOrEqual(visibile ?? 0);
  };
  const largo = (page.viewportSize()?.width ?? 0) >= 1280;
  if (largo) {
    // Computer: la guida è una colonna a destra, sul passo da cui si è partiti.
    const pannello = page.getByRole('complementary', { name: 'Guida accanto al programma' });
    await expect(pannello.getByRole('heading', { name: 'Controlli di oggi' })).toBeVisible();
    await expect(pannello.locator('li[aria-current="step"]')).toContainText('Sei a questo passo');
    // Resta cambiando pagina, e l'elenco torna a righe invece di una tabella stretta.
    await page.getByTestId('sidebar').getByRole('link', { name: 'Registri', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Registri' })).toBeVisible();
    await expect(pannello).toBeVisible();
    await expect(page.getByRole('main').getByRole('table')).toHaveCount(0);
    await senzaScorrereDiLato();
    await pannello.getByRole('link', { name: 'Apri a tutta pagina' }).click();
    await expect(finestra.getByRole('heading', { name: 'Controlli di oggi' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(finestra).toBeHidden();
    await pannello.getByRole('button', { name: 'Chiudi la guida' }).click();
    await expect(pannello).toBeHidden();
    await expect(page.getByRole('main').getByRole('table')).toBeVisible();
  } else {
    // Telefono: una barra fissa riporta alla guida, sullo stesso passo.
    const barra = page.getByRole('region', { name: 'Guida accanto al programma' });
    await expect(barra).toBeInViewport();
    await senzaScorrereDiLato();
    await page.getByTestId('barra-inferiore').getByRole('link', { name: 'Registri' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Registri' })).toBeVisible();
    await barra.getByRole('link', { name: /Torna alla guida/ }).click();
    await expect(finestra.locator('li[aria-current="step"]')).toBeInViewport();
    await finestra.getByRole('button', { name: 'Chiudi' }).click();
    await expect(finestra).toBeHidden();
    await expect(barra).toBeVisible();
    await barra.getByRole('button', { name: 'Chiudi la guida' }).click();
    await expect(barra).toBeHidden();
  }
});
