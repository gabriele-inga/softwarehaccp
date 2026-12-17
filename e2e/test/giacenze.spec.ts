/**
 * E2E (F-146): gli alimenti etichettati della demo in «Oggi» e nella pagina delle giacenze; il
 * Dipendente ne chiude uno dopo la conferma. Desktop e mobile condividono il database: ognuno chiude
 * un alimento diverso.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Giacenze etichettate: evidenza in Oggi e chiusura con conferma', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  const daControllare = page.getByRole('region', { name: 'Alimenti etichettati da controllare' });
  // Si guarda la riga del ragù: se tra il caricamento dei dati e la prova passa la mezzanotte, nel
  // riquadro entrano «in scadenza» anche i ravioli, che durano un giorno di più.
  const ragu = daControllare.getByRole('listitem').filter({ hasText: 'Ragù di carne (demo)' });
  await expect(ragu).toHaveCount(1);
  await expect(ragu.getByText('In scadenza')).toBeVisible();
  await expect(daControllare.getByText(/Salsa di pomodoro/)).toHaveCount(0);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Giacenze etichettate' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Giacenze etichettate' })).toBeVisible();
  await expect(page.getByText('Avviso «in scadenza» 1 giorno prima della data.')).toBeVisible();
  const elenco = page.getByRole('region', { name: 'In giacenza' });
  await expect(elenco.getByText('Ravioli ricotta e mozzarella (demo)')).toBeVisible();

  const [nome, pulsante, esito] =
    info.project.name === 'mobile'
      ? ['Salsa di pomodoro (demo)', 'consumato', 'Consumato']
      : ['Brodo vegetale (demo)', 'eliminato', 'Eliminato'];
  await page.getByRole('button', { name: `Segna «${nome}» come ${pulsante}` }).click();
  // Issue #193, B-07: l'esito non si può annullare, quindi si conferma.
  await page.getByRole('button', { name: `Segna come ${pulsante}`, exact: true }).click();
  await expect(page.getByText(`«${nome}» segnato come ${pulsante}.`)).toBeVisible();
  await expect(elenco.getByText(nome, { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Consumate o eliminate' }).click();
  const chiuse = page.getByRole('region', { name: 'Consumate o eliminate' });
  await expect(chiuse.getByText('Crema pasticcera (demo)')).toBeVisible();
  await expect(
    chiuse
      .getByTestId('giacenza')
      .filter({ hasText: nome })
      .getByText(new RegExp(`${esito} il`)),
  ).toBeVisible();
});
