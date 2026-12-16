/**
 * E2E (F-270): profilo, nuova azienda e testi legali si aprono in una finestra sopra la pagina in
 * cui si è. Chiudendola (Esc, X, clic fuori, tasto indietro) si ritrova la pagina com'era.
 */
import type { Page } from '@playwright/test';
import { datiDemo, expect, sezioneProfilo, test } from './fixture.js';

async function accedi(page: Page) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
}

async function dalMenu(page: Page, voce: string) {
  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('link', { name: voce }).click();
}

test('Il profilo si apre sopra la pagina e chiudendolo non si perde il posto', async ({ page }) => {
  await accedi(page);
  const nc = `/t/${datiDemo().tenantId}/nc`;
  await page.goto(nc);
  await expect(page.getByRole('heading', { level: 1, name: /Non conformità/ })).toBeVisible();
  const finestra = page.getByRole('dialog', { name: 'Profilo e sicurezza' });

  await dalMenu(page, 'Profilo e sicurezza');
  await expect(finestra).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(finestra).toBeHidden();
  await expect(page).toHaveURL(nc);
  await expect(page.getByRole('button', { name: /Menu del profilo/ })).toBeFocused();

  await dalMenu(page, 'Profilo e sicurezza');
  await finestra.getByRole('button', { name: 'Chiudi' }).click();
  await expect(finestra).toBeHidden();
  await expect(page).toHaveURL(nc);

  // Il tasto indietro del browser (o del telefono) chiude la finestra, non la pagina.
  await dalMenu(page, 'Profilo e sicurezza');
  await expect(finestra).toBeVisible();
  await page.goBack();
  await expect(finestra).toBeHidden();
  await expect(page).toHaveURL(nc);
});

test('Un file aperto dal profilo sta sopra la finestra; Esc chiude solo quello', async ({
  page,
}) => {
  await accedi(page);
  await page.goto('/profilo');
  const finestra = await sezioneProfilo(page, 'I tuoi dati');
  await finestra.getByRole('button', { name: 'Scarica i miei dati personali' }).click();
  const anteprima = page.getByRole('dialog', { name: 'I miei dati personali (JSON)' });
  // Cliccabile davvero: se fosse sotto la finestra, la prova si fermerebbe qui.
  await anteprima.getByRole('button', { name: 'Chiudi' }).click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(anteprima).toBeHidden();
  await expect(finestra).toBeVisible();
});

test('Termini e privacy si aprono dalle Impostazioni, in una finestra', async ({ page }) => {
  await accedi(page);
  await page.goto(`/t/${datiDemo().tenantId}/altro`);
  await page.getByRole('link', { name: 'Termini di servizio' }).click();
  const finestra = page.getByRole('dialog', { name: 'Termini di servizio' });
  await expect(
    finestra.getByRole('heading', { level: 1, name: 'Termini di servizio' }),
  ).toBeVisible();
  // La prima riga parte subito: nessuna barra sopra.
  const [f, h] = [
    await finestra.boundingBox(),
    await finestra.getByRole('heading', { level: 1 }).boundingBox(),
  ];
  expect((h?.y ?? 0) - (f?.y ?? 0)).toBeLessThan(40);
});
