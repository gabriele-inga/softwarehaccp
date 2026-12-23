/** E2E (F-066): un fuori limite registrato dal Dipendente arriva nel centro notifiche. */
import { datiDemo, expect, test } from './fixture.js';

test('Notifiche: fuori limite ⇒ campanella della Responsabile e link alla registrazione', async ({
  page,
  dati,
}, info) => {
  const demo = datiDemo();
  // Ricevimento a evento: nessuna finestra da aprire, nessun conflitto con gli altri test.
  const punto = 'Ricevimento merci';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page
    .getByRole('region', { name: /A evento/ })
    .getByRole('link', { name: `Registra ${punto}` })
    .click();
  await page.getByLabel('Fornitore').selectOption({ label: 'Ortofrutta Bianchi (demo)' });
  await page.getByLabel('Prodotto', { exact: true }).fill(`Insalata (${info.project.name})`);
  for (const [domanda, risposta] of [
    ['Imballo integro', 'Sì'],
    ['Etichetta presente e leggibile', 'No'],
    ['Documento di trasporto presente', 'Sì'],
  ] as const) {
    await page
      .getByRole('group', { name: domanda })
      .getByRole('button', { name: risposta })
      .click();
  }
  await page
    .getByRole('group', { name: 'Che cosa hai fatto per sistemare? (obbligatorio)' })
    .getByLabel('Merce respinta')
    .check();
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText(/Registrazione salvata: fuori limite/)).toBeVisible();
  await dati.smistaNotifiche(demo.tenantId);

  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByRole('link', { name: /^Notifiche: \d+ non lett/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Notifiche' })).toBeVisible();
  await page
    .getByRole('button', { name: new RegExp(`Fuori limite: ${punto}`) })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1, name: punto })).toBeVisible();
});
