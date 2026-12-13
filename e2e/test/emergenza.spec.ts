/**
 * E2E (F-209): pulsante di emergenza nella "Trattoria da Esempio". Ahmed (dipendente) apre il
 * pulsante dall'intestazione, attiva in due passaggi un guasto del freddo, segna un passo e
 * vede la NC aperta; l'emergenza di prova chiusa dei dati demo è nell'elenco.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Emergenza: attivazione in due passaggi, passi e NC', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Emergenza', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Emergenza' })).toBeVisible();
  await expect(
    page.getByTestId('voce-emergenza').filter({ hasText: 'Chiusa' }).first(),
  ).toBeVisible();

  await page
    .getByLabel('Tipo di emergenza')
    .selectOption({ label: 'Guasto del freddo o blackout (demo)' });
  await page
    .getByLabel('Cosa sta succedendo')
    .fill(`Prova E2E ${info.project.name}: frigo a 10 °C`);
  await page.getByRole('button', { name: 'Avanti' }).click();
  const conferma = page.getByRole('alertdialog');
  await expect(conferma).toContainText('Confermi l’attivazione');
  await conferma.getByRole('button', { name: 'Sì, attiva l’emergenza' }).click();

  await expect(page.getByText('1. Tieni chiuse le porte di frigoriferi e celle')).toBeVisible();
  await expect(page.getByText(/Tecnico del freddo: 000 0000000/)).toBeVisible();
  await expect(page.getByRole('link', { name: /^Non conformità NC-/ })).toBeVisible();
  await page
    .getByRole('button', {
      name: 'Segna come fatto: Misura e annota la temperatura degli alimenti',
    })
    .click();
  await expect(
    page.getByTestId('timeline').getByText('Passo fatto: Misura e annota'),
  ).toBeVisible();
  // Il dipendente non chiude l'emergenza: serve l'approvazione.
  await expect(page.getByRole('heading', { name: 'Chiudi l’emergenza' })).toHaveCount(0);
});
