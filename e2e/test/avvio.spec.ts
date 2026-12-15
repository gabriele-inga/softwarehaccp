/** E2E (F-025): avvio guidato completo di una nuova azienda da smartphone. */
import { expect, test } from './fixture.js';

test('Avvio guidato: azienda, sede, invito, registri', async ({ page, dati }, info) => {
  test.skip(info.project.name !== 'mobile', 'Procedura verificata da smartphone');
  const u = await dati.utente();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();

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
  await expect(page.getByTestId('azienda-attiva')).toContainText('Osteria Avvio E2E');
  await expect(page.getByText('Passo 4 di 4')).toBeHidden();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});

test('Avvio guidato con il pacchetto di una tipologia (F-104)', async ({ page, dati }, info) => {
  test.skip(info.project.name !== 'desktop', 'Pacchetto verificato su desktop');
  const u = await dati.utente();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(u.email);
  await page.getByLabel('Password').fill(u.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Ragione sociale').fill('Gastronomia Pacchetto E2E');
  await page.getByRole('button', { name: 'Crea l’azienda' }).click();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByLabel('Nome della sede').fill('Corso Italia 3');
  await page.getByRole('button', { name: 'Aggiungi la sede' }).click();
  await expect(page.getByRole('list', { name: 'Sedi aggiunte' })).toContainText('Corso Italia 3');
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Salta per ora' }).click();

  await page.getByLabel('Tipo di attività').selectOption('gastronomia');
  await expect(page.getByLabel('Oli di frittura')).toBeChecked();
  const procedure = page.getByRole('group', { name: 'Procedure da adottare in bozza' });
  await expect(procedure.getByLabel('Cottura')).toBeChecked();
  await procedure.getByLabel('Somministrazione').uncheck();
  await page.getByRole('button', { name: 'Termina e vai alla pagina iniziale' }).click();
  // Fine dell'avvio: si arriva alla pagina iniziale dopo aver creato registri e procedure.
  await expect(page).toHaveURL(/\/t\/[0-9a-f-]+$/);

  const tenantId = new URL(page.url()).pathname.split('/')[2] ?? '';
  await page.goto(`/t/${tenantId}/procedure`);
  const elenco = page.getByRole('region', { name: 'Procedure dell’azienda' });
  await expect(elenco.getByText('Cottura', { exact: true })).toBeVisible();
  await expect(elenco.getByText('Somministrazione', { exact: true })).toHaveCount(0);
  await page.goto(`/t/${tenantId}/impostazioni/modelli`);
  // Anche il filtro dei registri ha una voce con questo nome, nascosta finché non lo si apre.
  await expect(page.getByText('Oli di frittura').filter({ visible: true }).first()).toBeVisible();
});
