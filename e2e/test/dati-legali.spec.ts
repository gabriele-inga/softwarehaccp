/**
 * E2E (F-171): titolare, SCIA e visura camerale della "Trattoria da Esempio". Dati demo visibili
 * da Altro, modifica e salvataggio (solo il desktop: i due progetti girano in parallelo sugli
 * stessi dati), impresa e SCIA in evidenza nella modalità ispezione.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Titolare, SCIA e visura: consultazione, modifica e modalità ispezione', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Titolare e documenti d’apertura (SCIA, visura)' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Titolare e documenti d’apertura (SCIA, visura)' }),
  ).toBeVisible();
  await expect(page.getByLabel('Cognome')).toHaveValue('Bianchi');
  await expect(page.getByLabel('Codice fiscale')).toHaveValue('BNCMRC80A01H501C');
  await expect(page.getByLabel('Numero o protocollo')).toHaveValue('SUAP-DEMO-0042');
  await expect(
    page.getByRole('button', { name: 'Apri Visura camerale - Trattoria da Esempio.pdf' }),
  ).toBeVisible();
  await expect(page.getByText('Documento del 03/11/2026 · Versione 1')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Apri Ricevuta SCIA - Via Roma 1.pdf' }),
  ).toBeVisible();

  if (info.project.name === 'desktop') {
    // Controllo formale del codice fiscale, poi salvataggio di un campo facoltativo.
    await page.getByLabel('Telefono').fill('06 0000000');
    await page.getByLabel('Codice fiscale').fill('BNCMRC80A01H501X');
    await page.getByRole('button', { name: 'Salva' }).first().click();
    await expect(page.getByText('Codice fiscale non valido')).toBeVisible();
    await page.getByLabel('Codice fiscale').fill('BNCMRC80A01H501C');
    await page.getByRole('button', { name: 'Salva' }).first().click();
    await expect(page.getByText('Dati salvati.')).toBeVisible();

    await page.getByLabel('Numero di riconoscimento').fill('DEMO 123');
    await page.getByRole('button', { name: 'Salva' }).nth(1).click();
    await expect(page.getByText('Dati della SCIA salvati.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Telefono')).toHaveValue('06 0000000');
    await expect(page.getByLabel('Numero di riconoscimento')).toHaveValue('DEMO 123');
  }

  // Modalità ispezione: impresa, titolare e SCIA della sede in evidenza.
  // Su telefono l’ispezione non è nella barra in alto: si passa dal menu (su desktop è uguale).
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Mostra i registri a un ispettore' }).first().click();
  const sezione = page.getByRole('region', { name: 'Impresa e sede' });
  await expect(sezione).toBeVisible();
  await expect(sezione.getByText('Legale rappresentante: Marco Bianchi')).toBeVisible();
  await expect(sezione.getByText('SCIA SUAP-DEMO-0042')).toBeVisible();
  await expect(sezione.getByRole('button', { name: 'Apri Ricevuta della SCIA' })).toBeVisible();
});
