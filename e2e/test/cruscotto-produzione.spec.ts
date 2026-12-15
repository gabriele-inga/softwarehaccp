/**
 * E2E (F-245): cruscotto di produzione della "Trattoria da Esempio" dai dati demo: indicatori,
 * grafico dei lotti al giorno con la tabella, lotti in scadenza con la finestra scelta e gli
 * indicatori che portano alla loro pagina (F-270: niente azioni che ripetono il menu).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Cruscotto di produzione: indicatori, grafico, scadenze, registro dei richiami', async ({
  page,
}) => {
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
  await page.getByRole('link', { name: 'Cruscotto di produzione' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Cruscotto di produzione' }),
  ).toBeVisible();

  const indicatori = page.getByRole('region', { name: 'Indicatori' });
  await expect(indicatori.getByText('Lotti prodotti (30 giorni)')).toBeVisible();
  await expect(indicatori.getByText('Prodotti attivi')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Lotti prodotti al giorno dal/ })).toBeVisible();
  await page.getByText('Mostra come tabella').click();
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(31);

  // Finestra di un anno: almeno un lotto della demo con la scadenza.
  await page.getByLabel('Entro quanti giorni').fill('365');
  await expect(
    page.getByRole('list', { name: 'Lotti in scadenza' }).getByRole('listitem').first(),
  ).toBeVisible();

  await expect(page.getByRole('button', { name: 'Nuovo lotto', exact: true })).toBeVisible();
  await indicatori
    .getByRole('link', { name: 'Richiami e ritiri aperti: apri il registro' })
    .click();
  await expect(page).toHaveURL(/\/richiami$/);
});
