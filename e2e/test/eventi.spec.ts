/**
 * E2E (F-223): registri a evento della "Trattoria da Esempio". Ahmed apre lo scongelamento dai
 * controlli a evento, collega una preparazione della sede, vede la durata calcolata e registra;
 * la pagina resta senza scorrimento orizzontale anche sullo smartphone.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Registri a evento: scongelamento collegato a una preparazione, durata calcolata', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  await page
    .getByRole('link', { name: 'Registra Scongelamento in cella', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Scongelamento in cella' }),
  ).toBeVisible();
  const scelta = page.getByLabel('Lotto o preparazione (facoltativo)');
  await expect(scelta.locator('optgroup[label="Preparazioni"] option').first()).toBeAttached();
  const valore = await scelta
    .locator('option', { hasText: 'Ravioli ricotta e mozzarella' })
    .first()
    .getAttribute('value');
  await scelta.selectOption(valore ?? '');
  await expect(scelta).toHaveValue(/^preparazione:/);
  await page.getByLabel('Prodotto', { exact: true }).fill('Ragù surgelato (E2E)');
  await page.getByLabel('Inizio', { exact: true }).fill('2026-12-10T18:00');
  await page.getByLabel('Fine', { exact: true }).fill('2026-12-11T07:30');
  await expect(page.getByRole('status', { name: 'Durata' })).toHaveText('13 h 30 min');

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  // Solo sul desktop si registra (i due progetti girano in parallelo sugli stessi dati).
  if (info.project.name !== 'desktop') return;
  await page.getByRole('button', { name: 'Conferma' }).click();
  // F-274: questo punto non ha limiti, quindi l'esito è neutro anche tra i «Fatti oggi».
  await expect(page.getByText(/^Registrazione salvata\. Nessun limite impostato:/)).toBeVisible();
  // La demo ha già uno scongelamento di oggi: si cerca proprio quello appena registrato.
  const nuova = await page
    .getByRole('link', { name: 'Vedi la registrazione' })
    .getAttribute('href');
  expect(nuova).toMatch(/\/registri\/[0-9a-f-]{36}$/);
  await page.goto(`/t/${demo.tenantId}/oggi`);
  const voce = page
    .getByRole('region', { name: 'Fatti oggi' })
    .getByRole('listitem')
    .filter({ has: page.locator(`a[href="${nuova ?? ''}"]`) });
  await expect(voce).toContainText('Scongelamento in cella');
  await expect(voce.getByText('nessun limite impostato')).toBeVisible();
});
